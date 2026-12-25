import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

import { cn_local } from './Card';

export const inputClass =
  'w-full rounded-[12px] border border-[var(--color-field-border)] bg-[var(--color-field)] px-3.5 py-2.5 text-[14px] font-semibold text-[var(--color-text-primary)] placeholder:font-normal placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-sage)] focus:ring-3 focus:ring-[var(--color-sage-glass)] focus:outline-none';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
}

export function Field({ label, hint, className, ...props }: FieldProps) {
  const id = useId();
  return (
    <div className={className}>
      <label
        htmlFor={id}
        className="mb-1.5 block text-[13px] font-bold text-[var(--color-text-secondary)]"
      >
        {label}
      </label>
      <input
        id={id}
        className={inputClass}
        aria-describedby={hint ? `${id}-hint` : undefined}
        {...props}
      />
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-[12px] text-[var(--color-text-muted)]">
          {hint}
        </p>
      )}
    </div>
  );
}

export function Notice({
  tone = 'error',
  children,
  className,
}: {
  tone?: 'error' | 'success' | 'info';
  children: ReactNode;
  className?: string;
}) {
  const tones = {
    error: 'bg-[var(--color-blush-glass)] border-[var(--color-blush)]',
    success: 'bg-[var(--color-sage-glass)] border-[var(--color-sage)]',
    info: 'bg-[var(--color-sky-glass)] border-[var(--color-sky)]',
  };
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn_local(
        'rounded-[12px] border px-4 py-3 text-[13.5px] font-semibold text-[var(--color-text-primary)]',
        tones[tone],
        className
      )}
    >
      {children}
    </div>
  );
}
