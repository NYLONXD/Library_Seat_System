import { useState } from 'react';
import { Button } from '../../components/Button.tsx';
import { FormPage } from '../../components/FormPage.tsx';
import type { KioskConfig, KioskUse } from './kiosk-config.ts';

export function KioskSetup({ onSave }: { onSave: (config: KioskConfig) => void }) {
  const [config, setConfig] = useState<KioskConfig>({ gate: '', key: '', use: 'entry' });
  const change = (part: Partial<KioskConfig>) => setConfig((old) => ({ ...old, ...part }));
  const field = 'min-h-12 w-full rounded-md border-2 border-ink bg-paper px-3 text-lg font-normal';

  return (
    <FormPage
      title="Set up this kiosk"
      onSubmit={() => onSave({ ...config, gate: config.gate.trim(), key: config.key.trim() })}
    >
      <p>You need the id and key of a gate. The seed command prints a link for each demo gate that fills this in.</p>
      <label className="grid gap-1.5 font-semibold">
        Gate id
        <input required className={field} value={config.gate} onChange={(e) => change({ gate: e.target.value })} />
      </label>
      <label className="grid gap-1.5 font-semibold">
        Gate key
        <input
          required
          type="password"
          autoComplete="off"
          className={field}
          value={config.key}
          onChange={(e) => change({ key: e.target.value })}
        />
      </label>
      <label className="grid gap-1.5 font-semibold">
        Where is it?
        <select className={field} value={config.use} onChange={(e) => change({ use: e.target.value as KioskUse })}>
          <option value="entry">Entrance</option>
          <option value="exit">Exit</option>
          <option value="sofa">Beside the sofas</option>
        </select>
      </label>
      <Button type="submit" className="min-h-12 text-lg">
        Start kiosk
      </Button>
    </FormPage>
  );
}
