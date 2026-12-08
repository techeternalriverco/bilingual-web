import { useId } from 'react';

type SwitchProps = {
  id?: string;
  label: string;
  help: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

/** A native keyboard-operable switch with an accessible label and description. */
export function Switch({ id, label, help, checked, onChange }: SwitchProps) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const helpId = `${controlId}-help`;
  return (
    <>
      <label className="switch-label" htmlFor={controlId}>
        <input
          id={controlId}
          type="checkbox"
          // biome-ignore lint/a11y/useAriaPropsForRole: The native checkbox supplies the checked state.
          role="switch"
          aria-describedby={helpId}
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span>{label}</span>
      </label>
      <p className="help-text" id={helpId}>
        {help}
      </p>
    </>
  );
}
