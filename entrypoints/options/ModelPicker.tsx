import { type KeyboardEvent, useEffect, useState } from 'react';
import { SavedStatus, useSavedStatus } from '@/components/SavedStatus';
import { messages } from '@/utils/messages';
import { fetchModels, type ModelInfo } from '@/utils/openrouter-models';
import { saveSettings } from '@/utils/settings';

type ModelList =
  | { state: 'loading' }
  | { state: 'loaded'; models: ModelInfo[] }
  | { state: 'failed' };

const optionId = (index: number) => `model-option-${index}`;

export function ModelPicker({ savedModel }: { savedModel: string }) {
  const [list, setList] = useState<ModelList>({ state: 'loading' });
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const status = useSavedStatus();

  useEffect(() => {
    let active = true;
    fetchModels().then(
      (models) => {
        if (!active) return;
        setList({ state: 'loaded', models });
        setActiveIndex(-1);
      },
      () => active && setList({ state: 'failed' }),
    );
    return () => {
      active = false;
    };
  }, []);

  const options = filterModels(availableModels(list, savedModel), query);

  function closeList() {
    setOpen(false);
    setQuery('');
    setActiveIndex(-1);
  }

  async function choose(model: ModelInfo) {
    closeList();
    await status.save(() => saveSettings({ model: model.id }));
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => Math.min(index + 1, options.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter' && open && options[activeIndex]) {
      event.preventDefault();
      void choose(options[activeIndex]);
    } else if (event.key === 'Escape') {
      closeList();
    }
  }

  return (
    <div className="setting-row model-picker">
      <label htmlFor="model" id="model-label">
        {messages.modelLabel}
      </label>
      <input
        id="model"
        aria-describedby="model-help"
        role="combobox"
        aria-expanded={open}
        aria-controls={open ? 'model-options' : undefined}
        aria-autocomplete="list"
        aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
        autoComplete="off"
        spellCheck={false}
        placeholder={savedModel}
        value={open ? query : savedModel}
        onClick={() => setOpen(true)}
        onBlur={closeList}
        onKeyDown={onKeyDown}
        onChange={(event) => {
          status.clear();
          setQuery(event.target.value);
          setActiveIndex(-1);
          setOpen(true);
        }}
      />
      {open && (
        // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: This list is the combobox popup.
        <ul id="model-options" role="listbox" aria-labelledby="model-label">
          {options.map((model, index) => (
            // biome-ignore lint/a11y/useFocusableInteractive lint/a11y/useKeyWithClickEvents: Keyboard events and focus stay on the combobox via aria-activedescendant.
            <li
              key={model.id}
              id={optionId(index)}
              // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: The list item represents an option in the combobox popup.
              role="option"
              aria-selected={index === activeIndex}
              // Keep focus in the input so its blur does not close the list before the click.
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => void choose(model)}
            >
              {model.name === model.id ? model.id : `${model.name} (${model.id})`}
            </li>
          ))}
        </ul>
      )}
      <SavedStatus state={status.state} />
      <p className="help-text" id="model-help">
        {messages.modelHelp}
      </p>
      {list.state === 'failed' && <p>{messages.modelListFailed}</p>}
    </div>
  );
}

/** While the list is loading or after it failed, the saved model is the only choice. */
function availableModels(list: ModelList, savedModel: string): ModelInfo[] {
  return list.state === 'loaded' ? list.models : [{ id: savedModel, name: savedModel }];
}

function filterModels(models: ModelInfo[], query: string): ModelInfo[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return models;
  return models.filter(
    (model) => model.id.toLowerCase().includes(needle) || model.name.toLowerCase().includes(needle),
  );
}
