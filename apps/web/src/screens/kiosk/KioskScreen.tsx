import { useState } from 'react';
import { ConnectionProvider } from '../../lib/connection.tsx';
import { useOfflineStart } from '../../lib/use-offline-start.ts';
import { useTitle } from '../../lib/use-title.ts';
import { Kiosk } from './Kiosk.tsx';
import { KioskSetup } from './KioskSetup.tsx';
import { forgetKioskConfig, loadKioskConfig, saveKioskConfig } from './kiosk-config.ts';

export function KioskScreen() {
  const [config, setConfig] = useState(loadKioskConfig);
  useOfflineStart();
  useTitle(config ? `Gate ${config.gate}` : 'Set up a gate kiosk');

  if (!config) {
    return (
      <KioskSetup
        onSave={(saved) => {
          saveKioskConfig(saved);
          setConfig(saved);
        }}
      />
    );
  }
  return (
    <ConnectionProvider>
      <Kiosk
        config={config}
        onForget={() => {
          forgetKioskConfig();
          setConfig(null);
        }}
      />
    </ConnectionProvider>
  );
}
