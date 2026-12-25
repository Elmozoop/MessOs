import { Plus, X } from 'lucide-react';
import { useState } from 'react';

import { Button } from '../../components/ui/Button';
import { cn_local } from '../../components/ui/Card';
import { inputClass, Notice } from '../../components/ui/Form';
import { Loading, PageHeader, Panel } from '../../components/ui/Page';
import { useApi } from '../../hooks/useApi';
import { api, errorMessage } from '../../lib/api';
import { MEAL_LABEL, WEEKDAYS } from '../../lib/format';
import { SAMPLE_MENU } from '../../lib/sampleMenu';

import type { MenuItem, WeeklyMenuSlot } from '../../types';

const MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0];

function SlotEditor({
  slot,
  onChange,
}: {
  slot: WeeklyMenuSlot;
  onChange: (items: MenuItem[]) => void;
}) {
  const where = `${WEEKDAYS[slot.weekday]} ${MEAL_LABEL[slot.type].toLowerCase()}`;
  const edit = (index: number, change: Partial<MenuItem>) =>
    onChange(slot.items.map((item, i) => (i === index ? { ...item, ...change } : item)));
  return (
    <div role="group" aria-label={where}>
      <h3 className="mb-2 text-[13px] font-bold text-[var(--color-text-secondary)]">
        {MEAL_LABEL[slot.type]}
      </h3>
      <ul className="flex flex-col gap-2">
        {slot.items.map((item, i) => (
          <li key={i} className="flex items-center gap-1.5">
            <input
              aria-label={`${where}, dish ${i + 1}`}
              className={inputClass}
              value={item.name}
              maxLength={60}
              placeholder="Dish"
              onChange={e => edit(i, { name: e.target.value })}
            />
            <input
              aria-label={`${where}, dish ${i + 1}, grams per person`}
              className={cn_local(inputClass, 'w-[84px] shrink-0 px-2.5')}
              type="number"
              min={1}
              max={5000}
              value={item.grams ?? ''}
              placeholder="grams"
              onChange={e => edit(i, { grams: e.target.value ? Number(e.target.value) : null })}
            />
            <button
              aria-label={`Remove ${item.name || `dish ${i + 1}`} from ${where}`}
              className="shrink-0 cursor-pointer rounded-lg p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-text-primary)]"
              onClick={() => onChange(slot.items.filter((_, other) => other !== i))}
            >
              <X className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
      <button
        aria-label={`Add dish to ${where}`}
        className="mt-2 flex cursor-pointer items-center gap-1 py-1 text-[13px] font-bold text-[var(--color-sage-text)] hover:underline"
        onClick={() => onChange([...slot.items, { name: '', grams: null }])}
      >
        <Plus className="h-4 w-4" /> Add dish
      </button>
    </div>
  );
}

export default function MenuPage() {
  const saved = useApi<WeeklyMenuSlot[]>('/admin/menu');
  const [draft, setDraft] = useState<WeeklyMenuSlot[] | null>(null);
  const [result, setResult] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!saved.data) return <Loading error={saved.error} retry={saved.reload} />;
  const slots = draft ?? saved.data;
  const isEmpty = slots.every(slot => slot.items.length === 0);

  const change = (next: WeeklyMenuSlot[]) => {
    setDraft(next);
    setResult(null);
  };

  const save = async () => {
    setBusy(true);
    try {
      const menu = await api<WeeklyMenuSlot[]>('/admin/menu', 'PUT', slots);
      saved.setData(() => menu);
      setDraft(null);
      setResult({ tone: 'success', text: 'Menu saved. Students see it now.' });
    } catch (e) {
      setResult({ tone: 'error', text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Weekly menu"
        action={
          <div className="flex gap-2.5">
            {isEmpty && (
              <Button variant="outline" onClick={() => change(SAMPLE_MENU)}>
                Fill in a sample week
              </Button>
            )}
            <Button disabled={!draft || busy} onClick={() => void save()}>
              Save menu
            </Button>
          </div>
        }
      >
        Repeats every week. Grams per person decide how much Kitchen tells you to cook. Leave a meal
        empty if it isn’t served.
      </PageHeader>
      {result && (
        <Notice tone={result.tone} className="mb-5">
          {result.text}
        </Notice>
      )}
      <div className="flex flex-col gap-5">
        {MONDAY_FIRST.map(weekday => (
          <Panel key={weekday} title={WEEKDAYS[weekday]}>
            <div className="grid gap-6 lg:grid-cols-3">
              {slots
                .filter(slot => slot.weekday === weekday)
                .map(slot => (
                  <SlotEditor
                    key={slot.type}
                    slot={slot}
                    onChange={items =>
                      change(slots.map(other => (other === slot ? { ...slot, items } : other)))
                    }
                  />
                ))}
            </div>
          </Panel>
        ))}
      </div>
    </>
  );
}
