import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { cn_local } from '../../components/ui/Card';
import { inputClass, Notice } from '../../components/ui/Form';
import { Loading, PageHeader, Panel } from '../../components/ui/Page';
import { useApi } from '../../hooks/useApi';
import { kilos, MEAL_LABEL, shortDate } from '../../lib/format';
import { MEAL_TYPES } from '../../types';

import type { HistoryMeal, MealType } from '../../types';

const axis = {
  axisLine: false,
  tickLine: false,
  tick: { fill: 'var(--color-text-muted)', fontSize: 12 },
};
const tooltip = {
  contentStyle: {
    background: 'var(--chart-surface)',
    border: '1px solid var(--color-line)',
    borderRadius: 12,
    color: 'var(--color-text-primary)',
  },
  itemStyle: { color: 'var(--color-text-primary)' },
  isAnimationActive: false,
};
const legendText = (value: string) => (
  <span className="text-[13px] text-[var(--color-text-secondary)]">{value}</span>
);

const WASTE = [
  { key: 'plateKg', name: 'Plate waste', color: 'var(--chart-1)' },
  { key: 'leftoverKg', name: 'Cooked, not served', color: 'var(--chart-2)' },
  { key: 'prepKg', name: 'Kitchen scraps', color: 'var(--chart-3)' },
] as const;

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const wasteOf = (meal: HistoryMeal) => meal.plateKg + meal.leftoverKg + meal.prepKg;

function Summary({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="glass p-5">
      <dt className="text-[13px] font-semibold text-[var(--color-text-secondary)]">{label}</dt>
      <dd>
        <div className="my-1.5 text-[1.8rem] leading-none font-bold text-[var(--color-text-primary)]">
          {value}
        </div>
        <div className="text-[13px] text-[var(--color-text-muted)]">{note}</div>
      </dd>
    </div>
  );
}

export default function InsightsPage() {
  const [days, setDays] = useState(28);
  const [type, setType] = useState<MealType>('lunch');
  const { data, error, reload } = useApi<HistoryMeal[]>(`/admin/history?days=${days}`);

  const wasteByDay = useMemo(() => {
    const byDate = new Map<string, Record<(typeof WASTE)[number]['key'], number>>();
    for (const meal of data ?? []) {
      const day = byDate.get(meal.date) ?? { plateKg: 0, leftoverKg: 0, prepKg: 0 };
      for (const { key } of WASTE) day[key] += meal[key];
      byDate.set(meal.date, day);
    }
    return [...byDate].map(([date, waste]) => ({ date, ...waste }));
  }, [data]);

  if (!data) return <Loading error={error} retry={reload} />;

  const served = sum(data.map(meal => meal.headcount));
  const waste = sum(data.map(wasteOf));
  const miss = sum(data.map(meal => Math.abs(meal.forecast - meal.headcount)));

  return (
    <>
      <PageHeader
        title="Insights"
        action={
          <select
            aria-label="Period"
            value={days}
            onChange={e => setDays(Number(e.target.value))}
            className={cn_local(inputClass, 'w-auto')}
          >
            <option value={7}>Last 7 days</option>
            <option value={28}>Last 28 days</option>
            <option value={90}>Last 90 days</option>
          </select>
        }
      >
        Built from the meals your staff recorded in Kitchen.
      </PageHeader>
      {error && <Notice className="mb-5">{error}</Notice>}

      {data.length === 0 ? (
        <Notice tone="info">
          Nothing is recorded for this period. After a meal is served, record its headcount and
          waste in Kitchen and it will show up here.
        </Notice>
      ) : (
        <div className="flex flex-col gap-5">
          <dl className="grid gap-3 sm:grid-cols-3">
            <Summary
              label="Food wasted"
              value={kilos(waste)}
              note={`Across ${data.length} recorded ${data.length === 1 ? 'meal' : 'meals'}`}
            />
            <Summary
              label="Waste per person served"
              value={served ? `${Math.round((waste / served) * 1000)} g` : '–'}
              note={`${served.toLocaleString('en-IN')} plates served`}
            />
            <Summary
              label="Forecast is off by"
              value={served ? `${((miss / served) * 100).toFixed(1)}%` : '–'}
              note={`${Math.round(miss / data.length)} people per meal on average`}
            />
          </dl>

          <Panel title="Waste per day (kg)">
            <div className="h-[280px]">
              <ResponsiveContainer>
                <BarChart data={wasteByDay} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--color-line)" />
                  <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={24} {...axis} />
                  <YAxis {...axis} />
                  <Tooltip
                    {...tooltip}
                    cursor={{ fill: 'var(--color-hover)' }}
                    labelFormatter={shortDate}
                    formatter={(value: number) => kilos(value)}
                  />
                  <Legend iconType="circle" iconSize={9} formatter={legendText} />
                  {WASTE.map(({ key, name, color }, i) => (
                    <Bar
                      key={key}
                      dataKey={key}
                      name={name}
                      stackId="waste"
                      fill={color}
                      stroke="var(--chart-surface)"
                      strokeWidth={1}
                      maxBarSize={28}
                      radius={i === WASTE.length - 1 ? [4, 4, 0, 0] : 0}
                      isAnimationActive={false}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <Panel
            title="Forecast and actual headcount"
            aside={
              <select
                aria-label="Meal"
                value={type}
                onChange={e => setType(e.target.value as MealType)}
                className={cn_local(inputClass, 'w-auto')}
              >
                {MEAL_TYPES.map(meal => (
                  <option key={meal} value={meal}>
                    {MEAL_LABEL[meal]}
                  </option>
                ))}
              </select>
            }
          >
            <div className="h-[280px]">
              <ResponsiveContainer>
                <LineChart
                  data={data.filter(meal => meal.type === type)}
                  margin={{ top: 4, right: 8, left: -16, bottom: 0 }}
                >
                  <CartesianGrid vertical={false} stroke="var(--color-line)" />
                  <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={24} {...axis} />
                  <YAxis {...axis} />
                  <Tooltip {...tooltip} labelFormatter={shortDate} />
                  <Legend iconType="plainline" iconSize={18} formatter={legendText} />
                  <Line
                    dataKey="headcount"
                    name="Served"
                    stroke="var(--chart-1)"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    isAnimationActive={false}
                  />
                  <Line
                    dataKey="forecast"
                    name="Forecast"
                    stroke="var(--chart-2)"
                    strokeWidth={2}
                    strokeDasharray="6 4"
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <details className="glass p-5 sm:p-6">
            <summary className="cursor-pointer text-[15px] font-extrabold text-[var(--color-text-primary)]">
              All recorded meals
            </summary>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[620px] text-right text-[13.5px] text-[var(--color-text-secondary)] tabular-nums">
                <thead className="text-[var(--color-text-muted)]">
                  <tr>
                    <th className="py-2 text-left">Meal</th>
                    <th>Served</th>
                    <th>Forecast</th>
                    {WASTE.map(({ key, name }) => (
                      <th key={key}>{name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...data].reverse().map(meal => (
                    <tr
                      key={`${meal.date}-${meal.type}`}
                      className="border-t border-[var(--color-line)]"
                    >
                      <th className="py-2 text-left font-semibold">
                        {shortDate(meal.date)}, {MEAL_LABEL[meal.type].toLowerCase()}
                      </th>
                      <td>{meal.headcount}</td>
                      <td>{meal.forecast}</td>
                      {WASTE.map(({ key }) => (
                        <td key={key}>{kilos(meal[key])}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      )}
    </>
  );
}
