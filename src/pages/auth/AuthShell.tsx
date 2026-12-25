import { Leaf } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';

import { Button } from '../../components/ui/Button';
import { Notice } from '../../components/ui/Form';
import { useSession } from '../../context/SessionContext';
import { api, errorMessage } from '../../lib/api';

interface AuthShellProps {
  title: string;
  intro: string;
  submitLabel: string;
  endpoint: '/login' | '/register' | '/setup';
  children: ReactNode;
  footer?: ReactNode;
}

/** A form whose named fields are posted to `endpoint`, which starts a session. */
export function AuthShell({
  title,
  intro,
  submitLabel,
  endpoint,
  children,
  footer,
}: AuthShellProps) {
  const { refresh } = useSession();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError(null);
    try {
      await api(endpoint, 'POST', values);
      await refresh();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <main className="bg-canvas flex min-h-screen items-center justify-center p-4">
      <div className="glass w-full max-w-[420px] p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--color-action)]">
            <Leaf className="h-5 w-5 text-white" />
          </div>
          <span className="text-[20px] font-black tracking-tight text-[var(--color-text-primary)]">
            Smart Mess
          </span>
        </div>
        <h1 className="mb-1 font-serif text-[1.7rem] font-bold text-[var(--color-text-primary)]">
          {title}
        </h1>
        <p className="mb-6 text-[14px] text-[var(--color-text-secondary)]">{intro}</p>
        <form onSubmit={e => void submit(e)} className="flex flex-col gap-4">
          {children}
          {error && <Notice>{error}</Notice>}
          <Button type="submit" disabled={busy} className="mt-1 w-full">
            {busy ? 'One moment…' : submitLabel}
          </Button>
        </form>
        {footer && (
          <div className="mt-6 text-center text-[13.5px] text-[var(--color-text-secondary)]">
            {footer}
          </div>
        )}
      </div>
    </main>
  );
}
