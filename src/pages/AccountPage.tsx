import { useState, type FormEvent } from 'react';

import { Button } from '../components/ui/Button';
import { Field, Notice } from '../components/ui/Form';
import { PageHeader, Panel } from '../components/ui/Page';
import { useLoadedSession } from '../context/SessionContext';
import { api, errorMessage } from '../lib/api';

export function AccountPage() {
  const { user } = useLoadedSession();
  const [result, setResult] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      await api('/me/password', 'PUT', Object.fromEntries(new FormData(form)));
      form.reset();
      setResult({ tone: 'success', text: 'Password changed. Other devices were logged out.' });
    } catch (e) {
      setResult({ tone: 'error', text: errorMessage(e) });
    }
  };

  return (
    <div className="max-w-[460px]">
      <PageHeader title="Account">
        {user?.name} · {user?.email}
        {user?.room && ` · Room ${user.room}`}
      </PageHeader>
      <Panel title="Change password">
        <form onSubmit={e => void submit(e)} className="flex flex-col gap-4">
          <Field
            label="Current password"
            name="current"
            type="password"
            autoComplete="current-password"
            required
          />
          <Field
            label="New password"
            name="next"
            type="password"
            autoComplete="new-password"
            minLength={8}
            hint="At least 8 characters."
            required
          />
          {result && <Notice tone={result.tone}>{result.text}</Notice>}
          <Button type="submit">Change password</Button>
        </form>
      </Panel>
    </div>
  );
}
