import { useState, type FormEvent } from 'react';

import { Button } from '../../components/ui/Button';
import { Field, Notice } from '../../components/ui/Form';
import { Loading, PageHeader, Panel } from '../../components/ui/Page';
import { useSession } from '../../context/SessionContext';
import { useApi } from '../../hooks/useApi';
import { api, errorMessage } from '../../lib/api';
import { MEAL_LABEL } from '../../lib/format';
import { MEAL_TYPES } from '../../types';

import type { MessSettings } from '../../types';

export default function SettingsPage() {
  const { refresh } = useSession();
  const { data, error, reload, setData } = useApi<MessSettings>('/admin/settings');
  const [result, setResult] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  if (!data) return <Loading error={error} retry={reload} />;

  const run = async (request: () => Promise<MessSettings>, done: string) => {
    try {
      const settings = await request();
      setData(() => settings);
      setResult({ tone: 'success', text: done });
      await refresh();
    } catch (e) {
      setResult({ tone: 'error', text: errorMessage(e) });
    }
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const text = (key: string) => values.get(key) as string;
    const timing = (type: string) => ({
      serve: text(`${type}-serve`),
      cutoffHours: Number(text(`${type}-cutoff`)),
    });
    void run(
      () =>
        api('/admin/settings', 'PUT', {
          messName: text('messName'),
          timezone: text('timezone'),
          timings: {
            breakfast: timing('breakfast'),
            lunch: timing('lunch'),
            dinner: timing('dinner'),
          },
        }),
      'Settings saved.'
    );
  };

  const replaceCode = () => {
    if (window.confirm('Replace the join code? The old one stops working straight away.')) {
      void run(() => api('/admin/settings/join-code', 'POST'), 'New join code created.');
    }
  };

  return (
    <div className="max-w-[640px]">
      <PageHeader title="Settings" />
      {result && (
        <Notice tone={result.tone} className="mb-5">
          {result.text}
        </Notice>
      )}
      <Panel
        title="Student join code"
        className="mb-5"
        aside={
          <Button size="sm" variant="outline" onClick={replaceCode}>
            Replace code
          </Button>
        }
      >
        <p className="font-mono text-[1.8rem] font-bold tracking-[0.12em] text-[var(--color-text-primary)]">
          {data.joinCode}
        </p>
        <p className="mt-1 text-[13.5px] text-[var(--color-text-secondary)]">
          Put it on the notice board. Students need it to create an account.
        </p>
      </Panel>
      <Panel title="Mess details">
        <form onSubmit={save} className="flex flex-col gap-5">
          <Field
            label="Mess name"
            name="messName"
            defaultValue={data.messName}
            maxLength={80}
            required
          />
          <Field
            label="Timezone"
            name="timezone"
            defaultValue={data.timezone}
            hint="For example Asia/Kolkata."
            required
          />
          {MEAL_TYPES.map(type => (
            <fieldset key={type}>
              <legend className="mb-2 text-[14px] font-extrabold text-[var(--color-text-primary)]">
                {MEAL_LABEL[type]}
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  label="Serving starts"
                  name={`${type}-serve`}
                  type="time"
                  defaultValue={data.timings[type].serve}
                  required
                />
                <Field
                  label="Answers close (hours before)"
                  name={`${type}-cutoff`}
                  type="number"
                  min={0}
                  max={72}
                  step={0.5}
                  defaultValue={data.timings[type].cutoffHours}
                  required
                />
              </div>
            </fieldset>
          ))}
          <Button type="submit">Save settings</Button>
        </form>
      </Panel>
    </div>
  );
}
