import { useState, type FormEvent } from 'react';

import { Button } from '../../components/ui/Button';
import { Field, Notice } from '../../components/ui/Form';
import { Loading, PageHeader, Panel } from '../../components/ui/Page';
import { useLoadedSession } from '../../context/SessionContext';
import { useApi } from '../../hooks/useApi';
import { useNow } from '../../hooks/useNow';
import { api, errorMessage } from '../../lib/api';
import { clockTime, dayLabel, duration, kilos, MEAL_LABEL } from '../../lib/format';

import type { AdminMeal, AdminMeals } from '../../types';

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="glass p-4 sm:p-5">
      <dt className="text-[13px] font-semibold text-[var(--color-text-secondary)]">{label}</dt>
      <dd className="mt-1.5 text-[1.9rem] leading-none font-bold text-[var(--color-text-primary)]">
        {value}
      </dd>
    </div>
  );
}

function forecastReason({ forecast }: AdminMeal): string {
  if (!forecast.basedOnMeals) {
    return 'Assumes everyone who hasn’t answered will come. Once three of these meals have a recorded headcount, the forecast learns from them.';
  }
  const percent = Math.round(forecast.silentShowRate * 100);
  return `Everyone who said yes, plus ${percent}% of those who haven’t answered. That share comes from your last ${forecast.basedOnMeals} similar meals.`;
}

const closesAt = (at: number, timezone: string) =>
  `${new Date(at).toLocaleDateString('en-GB', { weekday: 'short', timeZone: timezone })} ${clockTime(at, timezone)}`;

function MealPlan({ meal, now, timezone }: { meal: AdminMeal; now: number; timezone: string }) {
  const silent = meal.students - meal.yes - meal.no;
  const weighed = meal.menu.filter(item => item.grams !== null);
  return (
    <div className="flex flex-col gap-5 xl:flex-row xl:items-start">
      <div className="min-w-0 flex-1">
        <dl className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Students" value={meal.students} />
          <Stat label="Eating" value={meal.yes} />
          <Stat label="Skipping" value={meal.no} />
          <Stat label="No answer yet" value={silent} />
        </dl>
        <p className="text-[13.5px] text-[var(--color-text-secondary)]">
          {meal.cutoffAt > now
            ? `Answers close in ${duration(meal.cutoffAt - now)} (${closesAt(meal.cutoffAt, timezone)}). These numbers can still change.`
            : 'Answers are closed. These numbers are final.'}
        </p>
      </div>
      <section
        aria-label="Cooking plan"
        className="rounded-[22px] bg-[image:var(--gradient-feature)] p-6 text-white xl:w-[360px]"
      >
        <h2 className="text-[14px] font-bold">Cook for</h2>
        <p className="my-1 text-[3.2rem] leading-none font-bold">{meal.forecast.expected}</p>
        <p className="mb-4 text-[13px] leading-relaxed">{forecastReason(meal)}</p>
        {weighed.length > 0 && (
          <ul>
            {weighed.map((item, i) => (
              <li
                key={i}
                className="flex justify-between gap-4 border-t border-white/25 py-2.5 text-[14px] last:pb-0"
              >
                <span>{item.name}</span>
                <strong>{kilos((meal.forecast.expected * item.grams!) / 1000)}</strong>
              </li>
            ))}
          </ul>
        )}
        {weighed.length < meal.menu.length && (
          <p className="mt-3 border-t border-white/25 pt-3 text-[13px]">
            No portion weight set for{' '}
            {meal.menu
              .filter(item => item.grams === null)
              .map(item => item.name)
              .join(', ')}
            .
          </p>
        )}
      </section>
    </div>
  );
}

function LogForm({ meal, onSaved }: { meal: AdminMeal; onSaved: () => Promise<void> }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const number = (key: string) => Number(values.get(key) || 0);
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/meals/${meal.id}/log`, 'PUT', {
        headcount: number('headcount'),
        plateKg: number('plateKg'),
        prepKg: number('prepKg'),
        leftoverKg: number('leftoverKg'),
      });
      await onSaved();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  const weight = { type: 'number', min: 0, max: 10000, step: 'any', inputMode: 'decimal' } as const;
  return (
    <form onSubmit={e => void submit(e)} className="mt-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Field
          label="People served"
          name="headcount"
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          defaultValue={meal.log?.headcount}
          required
        />
        <Field
          label="Plate waste (kg)"
          name="plateKg"
          defaultValue={meal.log?.plateKg}
          {...weight}
        />
        <Field
          label="Cooked, not served (kg)"
          name="leftoverKg"
          defaultValue={meal.log?.leftoverKg}
          {...weight}
        />
        <Field
          label="Kitchen scraps (kg)"
          name="prepKg"
          defaultValue={meal.log?.prepKg}
          {...weight}
        />
      </div>
      {error && <Notice className="mt-3">{error}</Notice>}
      <Button type="submit" size="sm" disabled={busy} className="mt-4">
        Save record
      </Button>
    </form>
  );
}

function ServedMeal({
  meal,
  today,
  onSaved,
}: {
  meal: AdminMeal;
  today: string;
  onSaved: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const wasteKg = meal.log && meal.log.plateKg + meal.log.leftoverKg + meal.log.prepKg;
  const label = `${dayLabel(meal.date, today)}, ${MEAL_LABEL[meal.type].toLowerCase()}`;
  return (
    <li className="border-t border-[var(--color-line)] py-4 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="text-[14.5px] font-bold text-[var(--color-text-primary)]">{label}</h3>
          <p className="text-[13px] text-[var(--color-text-secondary)]">
            {meal.log
              ? `${meal.log.headcount} served, forecast ${meal.forecast.expected}, ${kilos(wasteKg!)} wasted`
              : `Not recorded. Forecast was ${meal.forecast.expected}.`}
          </p>
        </div>
        <Button
          size="sm"
          variant={meal.log || open ? 'outline' : 'default'}
          onClick={() => setOpen(!open)}
          aria-label={`${open ? 'Cancel' : meal.log ? 'Edit' : 'Record'} ${label}`}
        >
          {open ? 'Cancel' : meal.log ? 'Edit' : 'Record'}
        </Button>
      </div>
      {open && (
        <LogForm
          meal={meal}
          onSaved={async () => {
            await onSaved();
            setOpen(false);
          }}
        />
      )}
    </li>
  );
}

export default function KitchenPage() {
  const { timezone } = useLoadedSession();
  const { data, error, reload } = useApi<AdminMeals>('/admin/meals', 15_000);
  const now = useNow();
  const [selectedId, setSelectedId] = useState<number | null>(null);

  if (!data) return <Loading error={error} retry={reload} />;

  const upcoming = data.meals.filter(meal => meal.serveAt > now).slice(0, 6);
  const served = data.meals.filter(meal => meal.serveAt <= now).reverse();
  const selected = upcoming.find(meal => meal.id === selectedId) ?? upcoming[0];

  return (
    <>
      <PageHeader title="Kitchen">
        {selected
          ? `${dayLabel(selected.date, data.today)}’s ${MEAL_LABEL[selected.type].toLowerCase()} is served at ${clockTime(selected.serveAt, timezone)}: ${selected.menu.map(item => item.name).join(', ')}.`
          : 'No meals are coming up.'}
      </PageHeader>
      {error && <Notice className="mb-5">Showing the last numbers received. {error}</Notice>}

      {selected ? (
        <>
          <div role="group" aria-label="Choose a meal" className="mb-5 flex flex-wrap gap-2">
            {upcoming.map(meal => (
              <button
                key={meal.id}
                aria-pressed={meal === selected}
                onClick={() => setSelectedId(meal.id)}
                className={`min-h-10 cursor-pointer rounded-full border px-4 text-[13px] font-bold transition-colors ${meal === selected ? 'border-transparent bg-[var(--color-action)] text-white' : 'border-[var(--color-line)] bg-[var(--color-field)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'}`}
              >
                {dayLabel(meal.date, data.today)}, {MEAL_LABEL[meal.type].toLowerCase()}
              </button>
            ))}
          </div>
          <MealPlan meal={selected} now={now} timezone={timezone} />
        </>
      ) : (
        <Notice tone="info">
          Add dishes in Weekly menu. Students can start answering as soon as you save it.
        </Notice>
      )}

      {served.length > 0 && (
        <Panel title="Served in the last 7 days" className="mt-6">
          <ul>
            {served.map(meal => (
              <ServedMeal key={meal.id} meal={meal} today={data.today} onSaved={reload} />
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}
