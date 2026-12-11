import type { ReactNode } from 'react';

interface FieldProps {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}

/** Label, kolom isian, petunjuk, dan pesan galat dengan hubungan aria yang benar. */
export function Field({ id, label, error, hint, children }: FieldProps) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-sm font-medium text-danger-ink">
          {error}
        </p>
      )}
    </div>
  );
}

/** id elemen petunjuk atau galat yang menjelaskan isian (untuk aria-describedby). */
export const describedBy = (id: string, error?: string, hasHint = false) => (error ? `${id}-error` : hasHint ? `${id}-hint` : undefined);
