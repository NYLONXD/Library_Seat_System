export type KioskUse = 'entry' | 'exit' | 'sofa';

export interface KioskConfig {
  gate: string;
  key: string;
  use: KioskUse;
}

const STORAGE_KEY = 'library.kiosk';
const isUse = (value: string | null): value is KioskUse => value === 'entry' || value === 'exit' || value === 'sofa';

export function saveKioskConfig(config: KioskConfig): void {
  const text = JSON.stringify(config);
  // Each tab keeps its own gate, so several can be tried side by side. The device remembers the last one.
  sessionStorage.setItem(STORAGE_KEY, text);
  localStorage.setItem(STORAGE_KEY, text);
}

export function forgetKioskConfig(): void {
  sessionStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(STORAGE_KEY);
}

/** Reads the set-up link (#gate=ENTRY-1&use=entry&key=...) or what was saved before. */
export function loadKioskConfig(): KioskConfig | null {
  const link = new URLSearchParams(location.hash.slice(1));
  const gate = link.get('gate');
  const key = link.get('key');
  const use = link.get('use');
  if (gate && key && isUse(use)) {
    const config = { gate, key, use };
    saveKioskConfig(config);
    // The key must not stay in the address bar or the browser history.
    history.replaceState(null, '', location.pathname);
    return config;
  }
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(STORAGE_KEY) ?? 'null') as KioskConfig | null;
  } catch {
    return null;
  }
}
