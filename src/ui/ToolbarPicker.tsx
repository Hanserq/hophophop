import type { ReactNode } from 'react';

interface PickerProps {
  name: string;
  caption: string;
  title?: string;
  value: string | number;
  onSelect: (value: string) => void;
  children: ReactNode;
}

// The native select keeps full option names, keyboard navigation and the mobile picker.
export function ToolbarPicker({ name, caption, title, value, onSelect, children }: PickerProps) {
  return (
    <label className="toolbar-picker" title={title ?? name}>
      <span aria-hidden="true">{caption}</span>
      <select aria-label={name} value={value} onChange={(event) => onSelect(event.target.value)}>
        {children}
      </select>
    </label>
  );
}
