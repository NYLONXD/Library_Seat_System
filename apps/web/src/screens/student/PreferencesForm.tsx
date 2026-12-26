import { useState } from 'react';
import { Button } from '../../components/Button.tsx';
import { Problem } from '../../components/Problem.tsx';
import { useApi } from '../../lib/connection.tsx';
import type { Preferences, SeatsSummary } from '../../lib/types.ts';
import { useAction } from '../../lib/use-action.ts';
import { useLiveData } from '../../lib/use-live-data.ts';

export function PreferencesForm({ levels }: { levels: SeatsSummary['levels'] }) {
  const { data: saved } = useLiveData<Preferences>('/me/preferences');
  if (!saved) return null;
  return <Form levels={levels} saved={saved} />;
}

function Form({ levels, saved }: { levels: SeatsSummary['levels']; saved: Preferences }) {
  const api = useApi();
  const [choice, setChoice] = useState(saved);
  const [isSaved, setIsSaved] = useState(false);
  const { run, busy, error } = useAction(async () => {
    await api.put('/me/preferences', choice);
    setIsSaved(true);
  });
  const change = (part: Partial<Preferences>) => {
    setChoice((old) => ({ ...old, ...part }));
    setIsSaved(false);
  };
  const zones = [...new Set(levels.flatMap((level) => level.zones.map((zone) => zone.zone)))].sort();
  const field = 'min-h-12 w-full rounded-md border-2 border-ink bg-paper px-3 text-lg font-normal';

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void run();
      }}
    >
      <div>
        <h2 className="text-xl font-extrabold">Where you like to sit</h2>
        <p>We try this first the next time you come in.</p>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <label className="grid gap-1.5 font-semibold">
          Level
          <select
            className={field}
            value={choice.preferredLevel ?? ''}
            onChange={(event) => change({ preferredLevel: event.target.value ? Number(event.target.value) : null })}
          >
            <option value="">Any level</option>
            {levels.map(({ level }) => (
              <option key={level} value={level}>
                Level {level}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 font-semibold">
          Zone
          <select
            className={field}
            value={choice.preferredZone ?? ''}
            onChange={(event) => change({ preferredZone: event.target.value || null })}
          >
            <option value="">Any zone</option>
            {zones.map((zone) => (
              <option key={zone} value={zone}>
                Zone {zone}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Problem>{error}</Problem>
      <div className="flex items-center gap-4">
        <Button type="submit" look="outline" busy={busy}>
          Save preferences
        </Button>
        <span role="status">{isSaved && 'Preferences saved'}</span>
      </div>
    </form>
  );
}
