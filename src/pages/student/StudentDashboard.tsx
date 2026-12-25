import { Check, Clock, X } from 'lucide-react';
import { useState } from 'react';

import { Notice } from '../../components/ui/Form';
import { Loading, PageHeader, Panel } from '../../components/ui/Page';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { useLoadedSession } from '../../context/SessionContext';
import { useApi } from '../../hooks/useApi';
import { useNow } from '../../hooks/useNow';
import { api, errorMessage } from '../../lib/api';
import { clockTime, dayLabel, duration, kilos, MEAL_LABEL } from '../../lib/format';

import type { StudentMeal, StudentMeals, StudentStats } from '../../types';

const TAGS = ['tag-sage', 'tag-butter', 'tag-sky', 'tag-lavender', 'tag-peach'];

function AnswerButtons({
  meal,
  onAnswer,
}: {
  meal: StudentMeal;
  onAnswer: (eating: boolean | null) => void;
}) {
  const option = (value: boolean, label: string) => {
    const chosen = meal.eating === value;
    const Icon = value ? Check : X;
    const chosenClass = value
      ? 'bg-[var(--color-action)] text-white'
      : 'bg-[var(--color-decline)] text-white';
    return (
      <button
        aria-pressed={chosen}
        // Pressing the chosen answer again clears it.
        onClick={() => onAnswer(chosen ? null : value)}
        className={`flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[12px] px-5 text-[13.5px] font-bold transition-colors ${chosen ? chosenClass : 'bg-[var(--color-field)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'}`}
      >
        <Icon className="h-4 w-4" />
        {label}
      </button>
    );
  };
  return (
    <div
      role="group"
      aria-label={`${MEAL_LABEL[meal.type]} answer`}
      className="flex w-full gap-1.5 rounded-[15px] border border-[var(--color-line)] p-1 sm:w-auto"
    >
      {option(true, 'Eating')}
      {option(false, 'Skipping')}
    </div>
  );
}

function MealRow({
  meal,
  now,
  timezone,
  onAnswer,
}: {
  meal: StudentMeal;
  now: number;
  timezone: string;
  onAnswer: (eating: boolean | null) => void;
}) {
  const open = meal.cutoffAt > now;
  const closed =
    meal.eating === null ? 'No answer given' : meal.eating ? 'You’re eating' : 'You’re skipping';
  return (
    <li className="flex flex-col gap-3 border-t border-[var(--color-line)] py-4 first:border-t-0 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-2.5">
          <h3 className="text-[16px] font-bold text-[var(--color-text-primary)]">
            {MEAL_LABEL[meal.type]}
          </h3>
          <span className="text-[13px] text-[var(--color-text-muted)]">
            {clockTime(meal.serveAt, timezone)}
          </span>
        </div>
        <p className="mt-0.5 text-[13.5px] text-[var(--color-text-secondary)]">
          {meal.menu.map(item => item.name).join(', ')}
        </p>
        {open && (
          <p className="mt-1 text-[12.5px] text-[var(--color-text-muted)]">
            Answer within {duration(meal.cutoffAt - now)}
          </p>
        )}
      </div>
      {open ? (
        <AnswerButtons meal={meal} onAnswer={onAnswer} />
      ) : (
        <span className="shrink-0 text-[13px] font-bold text-[var(--color-text-muted)]">
          Closed · {closed}
        </span>
      )}
    </li>
  );
}

export function StudentDashboard() {
  const { user, timezone } = useLoadedSession();
  const { data, error, reload, setData } = useApi<StudentMeals>('/student/meals', 60_000);
  const stats = useApi<StudentStats>('/student/stats', 300_000).data;
  const now = useNow();
  const [saveError, setSaveError] = useState<string | null>(null);

  if (!data) return <Loading error={error} retry={reload} />;

  const answer = async (meals: StudentMeal[], eating: boolean | null) => {
    const ids = new Set(meals.map(meal => meal.id));
    setSaveError(null);
    setData(current => ({
      ...current,
      meals: current.meals.map(meal => (ids.has(meal.id) ? { ...meal, eating } : meal)),
    }));
    try {
      await Promise.all(
        meals.map(meal => api(`/student/meals/${meal.id}/response`, 'PUT', { eating }))
      );
    } catch (e) {
      setSaveError(`Your answer wasn’t saved. ${errorMessage(e)}`);
      await reload();
    }
  };

  const upcoming = data.meals.filter(meal => meal.serveAt > now);
  const open = upcoming.filter(meal => meal.cutoffAt > now);
  const unanswered = open.filter(meal => meal.eating === null);
  const next = unanswered[0];
  const days = [...new Set(upcoming.map(meal => meal.date))];

  return (
    <>
      <PageHeader title={`Hello, ${user?.name.split(' ')[0]}`}>
        {unanswered.length > 0
          ? `${unanswered.length} ${unanswered.length === 1 ? 'meal needs' : 'meals need'} your answer this week.`
          : open.length > 0
            ? 'You’ve answered every meal this week.'
            : 'There are no meals to answer right now.'}
      </PageHeader>
      {(saveError ?? error) && <Notice className="mb-5">{saveError ?? error}</Notice>}

      <div className="flex flex-col gap-5 xl:flex-row xl:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          {next && (
            <section
              aria-label="Next meal to answer"
              className="rounded-[22px] bg-[image:var(--gradient-feature)] p-6 text-white"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[13px] font-bold">
                <span>{dayLabel(next.date, data.today)}</span>
                <span className="flex items-center gap-1.5">
                  <Clock className="h-4 w-4" />
                  {duration(next.cutoffAt - now)} left to answer
                </span>
              </div>
              <h2 className="font-serif text-[1.9rem] leading-tight font-bold">
                {MEAL_LABEL[next.type]} at {clockTime(next.serveAt, timezone)}
              </h2>
              <ul className="mt-3 mb-5 flex flex-wrap gap-2">
                {next.menu.map((item, i) => (
                  <li
                    key={i}
                    className={`rounded-xl px-3 py-1.5 text-[13px] font-semibold ${TAGS[i % TAGS.length]}`}
                  >
                    {item.name}
                  </li>
                ))}
              </ul>
              <div className="flex gap-2.5">
                <button
                  className="min-h-12 flex-1 cursor-pointer rounded-[14px] bg-white px-4 text-[14px] font-bold text-[#1a4024] transition-opacity hover:opacity-90"
                  onClick={() => void answer([next], true)}
                >
                  I’m eating
                </button>
                <button
                  className="min-h-12 flex-1 cursor-pointer rounded-[14px] border-[1.5px] border-white/70 px-4 text-[14px] font-bold text-white transition-colors hover:bg-white/15"
                  onClick={() => void answer([next], false)}
                >
                  Skip this meal
                </button>
              </div>
            </section>
          )}

          {days.map(date => {
            const meals = upcoming.filter(meal => meal.date === date);
            const canSkip = meals.filter(meal => meal.cutoffAt > now && meal.eating !== false);
            return (
              <Panel
                key={date}
                title={dayLabel(date, data.today)}
                aside={
                  canSkip.length > 1 && (
                    <button
                      className="cursor-pointer py-1 text-[13px] font-bold text-[var(--color-sage-text)] hover:underline"
                      onClick={() => void answer(canSkip, false)}
                    >
                      Skip the whole day
                    </button>
                  )
                }
              >
                <ul>
                  {meals.map(meal => (
                    <MealRow
                      key={meal.id}
                      meal={meal}
                      now={now}
                      timezone={timezone}
                      onAnswer={eating => void answer([meal], eating)}
                    />
                  ))}
                </ul>
              </Panel>
            );
          })}
          {days.length === 0 && (
            <Panel>
              <p className="text-[14px] text-[var(--color-text-secondary)]">
                Your mess hasn’t published a menu yet. Meals will appear here once it does.
              </p>
            </Panel>
          )}
        </div>

        {stats && (
          <Panel title="Your record" className="xl:w-[320px]">
            <div className="mb-2 flex items-baseline justify-between text-[13.5px] text-[var(--color-text-secondary)]">
              <span>Answered in the last 30 days</span>
              <strong className="text-[var(--color-text-primary)]">
                {stats.recentAnswered} of {stats.recentMeals}
              </strong>
            </div>
            <ProgressBar
              progress={stats.recentMeals ? (stats.recentAnswered / stats.recentMeals) * 100 : 0}
              indicatorClassName="bg-[var(--color-action)]"
            />
            <dl className="mt-5 grid grid-cols-2 gap-3">
              {[
                ['Said eating', stats.saidYes],
                ['Skipped in time', stats.skipped],
              ].map(([label, value]) => (
                <div key={label} className="rounded-[14px] bg-[var(--color-field)] p-4">
                  <dt className="text-[12.5px] text-[var(--color-text-muted)]">{label}</dt>
                  <dd className="mt-1 text-[1.6rem] leading-none font-bold text-[var(--color-text-primary)]">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-[13.5px] text-[var(--color-text-secondary)]">
              {stats.notCookedKg > 0
                ? `By skipping in time you let the kitchen plan about ${kilos(stats.notCookedKg)} less food.`
                : 'Skip a meal before the deadline and the kitchen can cook less.'}
            </p>
          </Panel>
        )}
      </div>
    </>
  );
}
