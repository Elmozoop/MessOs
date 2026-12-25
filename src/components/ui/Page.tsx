import { cn_local } from './Card';
import { Notice } from './Form';

import type { ReactNode } from 'react';

export function PageHeader({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="mb-1 font-serif text-[1.9rem] leading-[1.2] font-bold text-[var(--color-text-primary)]">
          {title}
        </h1>
        {children && <p className="text-[14px] text-[var(--color-text-secondary)]">{children}</p>}
      </div>
      {action}
    </div>
  );
}

export function Panel({
  title,
  aside,
  className,
  children,
}: {
  title?: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn_local('glass p-5 sm:p-6', className)}>
      {title && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-extrabold text-[var(--color-text-primary)]">{title}</h2>
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

/** What a page shows before its data arrives, or when it can't be loaded. */
export function Loading({ error, retry }: { error: string | null; retry: () => Promise<void> }) {
  if (!error) {
    return (
      <p role="status" className="p-6 text-[14px] text-[var(--color-text-muted)]">
        Loading…
      </p>
    );
  }
  return (
    <Notice>
      {error}{' '}
      <button className="cursor-pointer underline" onClick={() => void retry()}>
        Try again
      </button>
    </Notice>
  );
}
