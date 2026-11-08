import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';

beforeEach(() => {
  fakeBrowser.reset();
  // No test touches the network: a test that needs fetch stubs it itself.
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new Error('fetch is not stubbed in this test'))),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
