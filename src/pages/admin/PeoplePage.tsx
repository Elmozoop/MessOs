import { useState } from 'react';

import { Button } from '../../components/ui/Button';
import { cn_local } from '../../components/ui/Card';
import { inputClass, Notice } from '../../components/ui/Form';
import { Loading, PageHeader, Panel } from '../../components/ui/Page';
import { useLoadedSession } from '../../context/SessionContext';
import { useApi } from '../../hooks/useApi';
import { api, errorMessage } from '../../lib/api';

import type { Person } from '../../types';

export default function PeoplePage() {
  const { user } = useLoadedSession();
  const { data, error, reload } = useApi<Person[]>('/admin/people');
  const [search, setSearch] = useState('');
  const [result, setResult] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  if (!data) return <Loading error={error} retry={reload} />;

  const run = async (action: () => Promise<string>) => {
    try {
      setResult({ tone: 'success', text: await action() });
      await reload();
    } catch (e) {
      setResult({ tone: 'error', text: errorMessage(e) });
    }
  };

  const update = (person: Person, change: Partial<Pick<Person, 'active' | 'role'>>, done: string) =>
    run(async () => {
      await api(`/admin/people/${person.id}`, 'PATCH', change);
      return done;
    });

  const resetPassword = (person: Person) => {
    if (!window.confirm(`Reset ${person.name}’s password? They’ll be logged out everywhere.`)) {
      return;
    }
    void run(async () => {
      const { temporaryPassword } = await api<{ temporaryPassword: string }>(
        `/admin/people/${person.id}/reset-password`,
        'POST'
      );
      return `${person.name}’s temporary password is ${temporaryPassword}. It won’t be shown again. Ask them to change it under Account.`;
    });
  };

  const makeStaff = (person: Person) => {
    if (window.confirm(`Give ${person.name} full staff access?`)) {
      void update(person, { role: 'admin' }, `${person.name} is now staff.`);
    }
  };

  const query = search.trim().toLowerCase();
  const shown = data.filter(person =>
    `${person.name} ${person.email} ${person.room}`.toLowerCase().includes(query)
  );
  const students = data.filter(person => person.role === 'student' && person.active).length;

  return (
    <>
      <PageHeader
        title="People"
        action={
          <input
            type="search"
            aria-label="Search people"
            placeholder="Name, room or email"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className={cn_local(inputClass, 'w-full sm:w-[260px]')}
          />
        }
      >
        {students} active {students === 1 ? 'student' : 'students'}. New students join with the code
        in Settings.
      </PageHeader>
      {result && (
        <Notice tone={result.tone} className="mb-5">
          {result.text}
        </Notice>
      )}
      <Panel>
        <ul>
          {shown.map(person => (
            <li
              key={person.id}
              className="flex flex-col gap-3 border-t border-[var(--color-line)] py-3.5 first:border-t-0 first:pt-0 last:pb-0 md:flex-row md:items-center md:justify-between"
            >
              <div className="min-w-0">
                <div className="text-[14.5px] font-bold text-[var(--color-text-primary)]">
                  {person.name}
                  <span className="ml-2 text-[13px] font-semibold text-[var(--color-text-muted)]">
                    {person.role === 'admin' ? 'Staff' : person.room && `Room ${person.room}`}
                    {!person.active && ' · Turned off'}
                  </span>
                </div>
                <div className="truncate text-[13px] text-[var(--color-text-secondary)]">
                  {person.email}
                </div>
              </div>
              {person.id === user?.id ? (
                <span className="text-[13px] text-[var(--color-text-muted)]">You</span>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="ghost" onClick={() => resetPassword(person)}>
                    Reset password
                  </Button>
                  {person.role === 'student' ? (
                    <Button size="sm" variant="ghost" onClick={() => makeStaff(person)}>
                      Make staff
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void update(
                          person,
                          { role: 'student' },
                          `${person.name} is now a student account.`
                        )
                      }
                    >
                      Remove staff access
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void update(
                        person,
                        { active: !person.active },
                        person.active
                          ? `${person.name} can no longer log in and isn’t counted for meals.`
                          : `${person.name} can log in again.`
                      )
                    }
                  >
                    {person.active ? 'Turn off' : 'Turn on'}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
        {shown.length === 0 && (
          <p className="text-[14px] text-[var(--color-text-secondary)]">
            Nobody matches “{search}”.
          </p>
        )}
      </Panel>
    </>
  );
}
