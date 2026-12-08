import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import App from './App';

afterEach(() => vi.useRealTimers());

describe('options save feedback', () => {
  it('keeps a failed key save until typing again and allows Save to retry', async () => {
    const user = userEvent.setup();
    render(<App />);
    const input = await screen.findByLabelText('OpenRouter API key');
    const form = input.closest('form')!;
    await user.type(input, 'test-key');
    vi.spyOn(fakeBrowser.storage.local, 'set').mockRejectedValueOnce(
      new Error('storage unavailable'),
    );
    await user.click(within(form).getByRole('button', { name: 'Save key' }));
    const status = within(form).getByRole('status');
    expect(status).toHaveTextContent("Couldn't save. Try again.");
    vi.useFakeTimers();
    await act(async () => vi.advanceTimersByTime(10000));
    expect(status).toHaveTextContent("Couldn't save. Try again.");
    fireEvent.change(input, { target: { value: 'retry-key' } });
    expect(status).toBeEmptyDOMElement();
    await act(async () => {
      fireEvent.submit(form);
    });
    expect(status).toHaveTextContent('Saved.');
  });

  it('reports a failed model save and clears it on the next edit', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ data: [{ id: 'test/model', name: 'Test model' }] })),
    );
    const user = userEvent.setup();
    render(<App />);
    const input = await screen.findByRole('combobox', { name: 'Model' });
    await user.click(input);
    const option = await screen.findByRole('option', { name: 'Test model (test/model)' });
    vi.spyOn(fakeBrowser.storage.local, 'set').mockRejectedValueOnce(
      new Error('storage unavailable'),
    );
    await user.click(option);
    const status = within(input.parentElement!).getByRole('status');
    expect(status).toHaveTextContent("Couldn't save. Try again.");
    await user.type(input, 'test');
    expect(status).toBeEmptyDOMElement();
    await user.click(screen.getByRole('option', { name: 'Test model (test/model)' }));
    expect(status).toHaveTextContent('Saved.');
  });
  it('does not report an older key save or replace a newer draft', async () => {
    const user = userEvent.setup();
    render(<App />);
    const input = await screen.findByLabelText('OpenRouter API key');
    const form = input.closest('form')!;
    await user.type(input, 'first-key');
    let finishSave!: () => void;
    vi.spyOn(fakeBrowser.storage.local, 'set').mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishSave = resolve;
        }),
    );
    await user.click(within(form).getByRole('button', { name: 'Save key' }));
    await user.type(input, '-new-draft');
    await act(async () => finishSave());
    expect(input).toHaveValue('first-key-new-draft');
    expect(within(form).getByRole('status')).toBeEmptyDOMElement();
  });
  it('confirms the key only after Save, expires it, and clears it when typing again', async () => {
    const user = userEvent.setup();
    render(<App />);
    const input = await screen.findByLabelText('OpenRouter API key');
    const form = input.closest('form')!;
    await user.type(input, 'test-key');
    expect(within(form).queryByText('Saved.')).not.toBeInTheDocument();
    vi.useFakeTimers();
    await act(async () => {
      fireEvent.submit(form);
    });
    const status = within(form).getByRole('status');
    expect(status).toHaveTextContent('Saved.');
    await act(async () => vi.advanceTimersByTime(2000));
    expect(status).toBeEmptyDOMElement();
    await act(async () => {
      fireEvent.submit(form);
    });
    expect(status).toHaveTextContent('Saved.');
    fireEvent.change(input, { target: { value: 'different-key' } });
    expect(status).toBeEmptyDOMElement();
  });
  it('confirms a keyboard model selection and clears after two seconds', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ data: [{ id: 'test/model', name: 'Test model' }] })),
    );
    const user = userEvent.setup();
    render(<App />);
    const input = await screen.findByRole('combobox', { name: 'Model' });
    await user.click(input);
    await screen.findByRole('option', { name: 'Test model (test/model)' });
    vi.useFakeTimers();
    await act(async () => {
      fireEvent.keyDown(input, { key: 'ArrowDown' });
    });
    await act(async () => {
      fireEvent.keyDown(input, { key: 'Enter' });
    });
    const status = within(input.parentElement!).getByRole('status');
    expect(status).toHaveTextContent('Saved.');
    await act(async () => vi.advanceTimersByTime(2000));
    expect(status).toBeEmptyDOMElement();
  });
  it('reports a failed switch save until the next toggle, without changing other statuses', async () => {
    const user = userEvent.setup();
    render(<App />);
    const toggle = await screen.findByRole('switch', { name: 'Header' });
    vi.spyOn(fakeBrowser.storage.local, 'set').mockRejectedValueOnce(
      new Error('storage unavailable'),
    );
    await user.click(toggle);
    const status = within(toggle.closest('label')!.parentElement!).getByRole('status');
    expect(status).toHaveTextContent("Couldn't save. Try again.");
    vi.useFakeTimers();
    await act(async () => vi.advanceTimersByTime(10000));
    expect(status).toHaveTextContent("Couldn't save. Try again.");
    await act(async () => {
      fireEvent.click(toggle);
    });
    expect(status).toHaveTextContent('Saved.');
  });

  it.each(['Hover translation', 'Hover modifier key'])(
    'confirms %s with its own expiring status',
    async (name) => {
      render(<App />);
      await screen.findByLabelText('OpenRouter API key');
      const control = screen.getByLabelText(name, { selector: 'input, select' });
      vi.useFakeTimers();
      await act(async () => {
        if (name === 'Hover translation') fireEvent.click(control);
        else fireEvent.change(control, { target: { value: 'alt' } });
      });
      const row =
        control.tagName === 'INPUT'
          ? control.closest('label')!.parentElement!
          : control.parentElement!;
      const status = within(row).getByRole('status');
      expect(status).toHaveTextContent('Saved.');
      expect(screen.getAllByText('Saved.')).toHaveLength(1);
      await act(async () => vi.advanceTimersByTime(2000));
      expect(status).toBeEmptyDOMElement();
    },
  );
  it.each(['Header', 'Footer', 'Navigation', 'Sidebar'])(
    'confirms %s independently and clears after two seconds',
    async (name) => {
      render(<App />);
      const toggle = await screen.findByRole('switch', { name });
      vi.useFakeTimers();
      await act(async () => {
        fireEvent.click(toggle);
      });
      const row = toggle.closest('label')!.parentElement!;
      const status = within(row).getByRole('status');
      expect(status).toHaveTextContent('Saved.');
      expect(screen.getAllByText('Saved.')).toHaveLength(1);
      await act(async () => vi.advanceTimersByTime(2000));
      expect(status).toBeEmptyDOMElement();
    },
  );
  it('keeps a failed select save visible until the next change', async () => {
    render(<App />);
    const select = await screen.findByRole('combobox', { name: 'Target language' });
    vi.spyOn(fakeBrowser.storage.local, 'set').mockRejectedValueOnce(
      new Error('storage unavailable'),
    );
    vi.useFakeTimers();
    await act(async () => {
      fireEvent.change(select, { target: { value: 'ja' } });
    });
    const status = within(select.parentElement!).getByRole('status');
    expect(status).toHaveTextContent("Couldn't save. Try again.");
    await act(async () => vi.advanceTimersByTime(10000));
    expect(status).toHaveTextContent("Couldn't save. Try again.");
    let finishSave!: () => void;
    vi.spyOn(fakeBrowser.storage.local, 'set').mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishSave = resolve;
        }),
    );
    await act(async () => {
      fireEvent.change(select, { target: { value: 'en' } });
    });
    expect(status).toBeEmptyDOMElement();
    await act(async () => finishSave());
    expect(status).toHaveTextContent('Saved.');
  });
  it('clears a successful confirmation after two seconds', async () => {
    render(<App />);
    const select = await screen.findByRole('combobox', { name: 'Target language' });
    vi.useFakeTimers();
    await act(async () => {
      fireEvent.change(select, { target: { value: 'ja' } });
    });
    const status = within(select.parentElement!).getByRole('status');
    expect(status).toHaveTextContent('Saved.');
    await act(async () => vi.advanceTimersByTime(1999));
    expect(status).toHaveTextContent('Saved.');
    await act(async () => vi.advanceTimersByTime(1));
    expect(status).toBeEmptyDOMElement();
  });
  it('confirms the target language only when its save resolves', async () => {
    const user = userEvent.setup();
    render(<App />);
    const select = await screen.findByRole('combobox', { name: 'Target language' });
    let finishSave!: () => void;
    vi.spyOn(fakeBrowser.storage.local, 'set').mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishSave = resolve;
        }),
    );
    await user.selectOptions(select, 'ja');
    expect(within(select.parentElement!).getByRole('status')).toBeEmptyDOMElement();
    await act(async () => finishSave());
    expect(within(select.parentElement!).getByRole('status')).toHaveTextContent('Saved.');
    expect(within(select.parentElement!).getByRole('status')).toHaveAttribute(
      'aria-live',
      'polite',
    );
  });
});
