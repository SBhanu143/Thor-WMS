/**
 * THOR ARISE — Chrome Extension Storage Utility
 * Uses chrome.storage.local when available, falls back to localStorage.
 */

export interface HistoryItem {
  id: string;
  type: 'qr' | 'barcode' | 'smart';
  value: string;
  timestamp: number;
}

export interface ExtensionSettings {
  petVisible: boolean;
  soundEnabled: boolean;
  petVolume: number;
  scannerBeep: boolean;
  autoStopScanner: boolean;
  reducedMotion: 'auto' | 'on' | 'off';
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  petVisible: true,
  soundEnabled: false,
  petVolume: 0.35,
  scannerBeep: true,
  autoStopScanner: true,
  reducedMotion: 'auto',
};

const HISTORY_KEY = 'thor_arise_ext_history';
const LEGACY_HISTORY_KEY = 'thor_wms_ext_history';
const SETTINGS_KEY = 'thor_arise_ext_settings';
const MAX_HISTORY = 50;

const isExtension = typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);

async function getFromStorage<T>(key: string, fallback: T): Promise<T> {
  if (isExtension) {
    return new Promise((resolve) => {
      chrome.storage.local.get(key, (result) => {
        resolve((result[key] as T) ?? fallback);
      });
    });
  }
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

async function setToStorage<T>(key: string, value: T): Promise<void> {
  if (isExtension) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [key]: value }, resolve);
    });
  }
  localStorage.setItem(key, JSON.stringify(value));
}

export async function addHistoryItem(item: Omit<HistoryItem, 'id' | 'timestamp'>): Promise<void> {
  const history = await getHistory();
  const newItem: HistoryItem = {
    ...item,
    id: `h-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: Date.now(),
  };
  const isDupe = history.slice(0, 3).some((h) => h.type === item.type && h.value === item.value);
  if (isDupe) return;
  const updated = [newItem, ...history].slice(0, MAX_HISTORY);
  await setToStorage(HISTORY_KEY, updated);
}

export async function getHistory(): Promise<HistoryItem[]> {
  const current = await getFromStorage<HistoryItem[]>(HISTORY_KEY, []);
  if (current.length > 0) return current;
  return getFromStorage<HistoryItem[]>(LEGACY_HISTORY_KEY, []);
}

export async function clearHistory(): Promise<void> {
  await setToStorage(HISTORY_KEY, []);
  await setToStorage(LEGACY_HISTORY_KEY, []);
}

export async function getSettings(): Promise<ExtensionSettings> {
  const saved = await getFromStorage<Partial<ExtensionSettings>>(SETTINGS_KEY, {});
  return { ...DEFAULT_SETTINGS, ...saved };
}

export async function saveSettings(settings: ExtensionSettings): Promise<void> {
  await setToStorage(SETTINGS_KEY, settings);
}
