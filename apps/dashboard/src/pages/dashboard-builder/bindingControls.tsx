// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The binding editor's small parts, shared by its query form and its cohort
 * and funnel forms: a column picker over the snapshot, and a titled section.
 */
import type { ReactNode } from 'react';
import { FormField, Select } from '@adminium/ui';

import type { SchemaColumn } from '../../studio/api.js';

export interface ColumnPickerProps {
  label: ReactNode;
  columns: readonly SchemaColumn[];
  value: string;
  onChange: (next: string) => void;
  /** Renders a leading blank row; the label for it (already translated). */
  blankLabel?: string | undefined;
  helper?: ReactNode | undefined;
  error?: ReactNode | undefined;
  disabled?: boolean | undefined;
}

/** One column `<select>` over the snapshot's columns for the chosen table. */
export function ColumnPicker({
  label,
  columns,
  value,
  onChange,
  blankLabel,
  helper,
  error,
  disabled,
}: ColumnPickerProps) {
  return (
    <FormField
      label={label}
      {...(helper !== undefined ? { helper } : {})}
      {...(error !== undefined ? { error } : {})}
    >
      <Select
        mono
        disabled={disabled === true || columns.length === 0}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {blankLabel === undefined ? null : <option value="">{blankLabel}</option>}
        {columns.map((column) => (
          <option key={column.name} value={column.name}>
            {column.name}
          </option>
        ))}
      </Select>
    </FormField>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-caption font-bold uppercase tracking-wide text-fg-subtle">{title}</h3>
      {children}
    </section>
  );
}
