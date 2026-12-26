import { useState } from 'react';
import { Button } from '../../components/Button.tsx';
import { Problem } from '../../components/Problem.tsx';
import { useApi } from '../../lib/connection.tsx';
import type { Settings } from '../../lib/types.ts';
import { useAction } from '../../lib/use-action.ts';
import { useLiveData } from '../../lib/use-live-data.ts';

type NumberKey = { [K in keyof Settings]: Settings[K] extends number ? K : never }[keyof Settings];
type TimeKey = 'opensAt' | 'closesAt' | 'examClosesAt';

const TIMES: { key: TimeKey; label: string }[] = [
  { key: 'opensAt', label: 'Opens' },
  { key: 'closesAt', label: 'Closes' },
  { key: 'examClosesAt', label: 'Closes on exam days' },
];

const NUMBERS: { key: NumberKey; label: string; unit: string; help: string; min: number; max: number }[] = [
  { key: 'sessionMinutes', label: 'Session', unit: 'minutes', help: 'How long a seat is given for.', min: 1, max: 1440 },
  { key: 'extensionMinutes', label: 'Extension', unit: 'minutes', help: 'Added each time a student extends. Only while nobody is waiting.', min: 1, max: 1440 },
  { key: 'breakMinutes', label: 'Break', unit: 'minutes', help: 'How long a seat is held after pressing Break.', min: 1, max: 240 },
  { key: 'offerMinutes', label: 'Seat offer', unit: 'minutes', help: 'How long a waiting student has to claim a seat.', min: 1, max: 240 },
  { key: 'duplicateTapSeconds', label: 'Double tap', unit: 'seconds', help: 'The same card at the same gate is ignored for this long.', min: 0, max: 60 },
  { key: 'jobSeconds', label: 'Automatic check', unit: 'seconds', help: 'How often breaks, offers and closing time are checked.', min: 5, max: 300 },
];

export function SettingsPage() {
  const { data, error } = useLiveData<Settings>('/admin/settings');
  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="mb-8 text-4xl font-extrabold">Settings</h1>
      <Problem>{error?.message}</Problem>
      {data && <SettingsForm initial={data} />}
    </main>
  );
}

const field = 'min-h-11 rounded-md border-2 border-ink bg-paper px-3';

function SettingsForm({ initial }: { initial: Settings }) {
  const api = useApi();
  const [settings, setSettings] = useState(initial);
  const [isSaved, setIsSaved] = useState(false);
  const { run, busy, error } = useAction(async () => {
    setSettings(await api.put<Settings>('/admin/settings', settings));
    setIsSaved(true);
  });
  const change = (part: Partial<Settings>) => {
    setSettings((old) => ({ ...old, ...part }));
    setIsSaved(false);
  };

  return (
    <form
      className="grid gap-12"
      onSubmit={(event) => {
        event.preventDefault();
        void run();
      }}
    >
      <fieldset>
        <legend className="mb-4 w-full">
          <h2 className="border-b-4 border-brand pb-1 text-xl font-extrabold">Opening hours</h2>
        </legend>
        <div className="flex flex-wrap gap-6">
          {TIMES.map(({ key, label }) => (
            <label key={key} className="grid gap-1.5 font-semibold">
              {label}
              <input
                required
                type="time"
                className={field}
                value={settings[key]}
                onChange={(event) => change({ [key]: event.target.value })}
              />
            </label>
          ))}
        </div>
        <ExamPeriods periods={settings.examPeriods} onChange={(examPeriods) => change({ examPeriods })} />
      </fieldset>

      <fieldset>
        <legend className="mb-4 w-full">
          <h2 className="border-b-4 border-brand pb-1 text-xl font-extrabold">Times and limits</h2>
        </legend>
        <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
          {NUMBERS.map(({ key, label, unit, help, min, max }) => (
            <div key={key}>
              <label htmlFor={key} className="font-semibold">
                {label}
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  id={key}
                  required
                  type="number"
                  min={min}
                  max={max}
                  aria-describedby={`${key}-help`}
                  className={`${field} w-28 tabular-nums`}
                  value={Number.isNaN(settings[key]) ? '' : settings[key]}
                  onChange={(event) => change({ [key]: event.target.valueAsNumber })}
                />
                {unit}
              </div>
              <p id={`${key}-help`} className="mt-1 text-ink-soft">
                {help}
              </p>
            </div>
          ))}
        </div>
      </fieldset>

      <div className="grid justify-items-start gap-4">
        <p>Changes apply to the next tap. Sessions that have already started keep their end time.</p>
        <Problem>{error}</Problem>
        <div className="flex items-center gap-4">
          <Button type="submit" busy={busy}>
            Save settings
          </Button>
          <span role="status">{isSaved && 'Settings saved'}</span>
        </div>
      </div>
    </form>
  );
}

function ExamPeriods({
  periods,
  onChange,
}: {
  periods: Settings['examPeriods'];
  onChange: (periods: Settings['examPeriods']) => void;
}) {
  const update = (index: number, part: Partial<Settings['examPeriods'][number]>) =>
    onChange(periods.map((period, i) => (i === index ? { ...period, ...part } : period)));

  return (
    <div className="mt-6 grid justify-items-start gap-3">
      <h3 className="font-semibold">Exam days</h3>
      {periods.length === 0 && <p>No exam days are set, so the library closes at its normal time every day.</p>}
      {periods.map((period, index) => (
        <div key={index} role="group" aria-label={`Exam period ${index + 1}`} className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2">
            From
            <input
              required
              type="date"
              className={field}
              value={period.from}
              onChange={(event) => update(index, { from: event.target.value })}
            />
          </label>
          <label className="flex items-center gap-2">
            to
            <input
              required
              type="date"
              min={period.from}
              className={field}
              value={period.to}
              onChange={(event) => update(index, { to: event.target.value })}
            />
          </label>
          <button
            type="button"
            onClick={() => onChange(periods.filter((_, i) => i !== index))}
            className="min-h-11 underline underline-offset-4"
          >
            Remove
          </button>
        </div>
      ))}
      <Button look="outline" onClick={() => onChange([...periods, { from: '', to: '' }])}>
        Add exam days
      </Button>
    </div>
  );
}
