import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getDatabase, type AppDatabase } from '../db/database';
import type { AppSettings, Attempt } from '../types/domain';
import { DEFAULT_SETTINGS } from '../db/repositories/settingsRepository';

interface AppContextValue {
  db: AppDatabase | null;
  loading: boolean;
  error: string | null;
  settings: AppSettings;
  pendingAttempt: Attempt | null;
  refreshPendingAttempt: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  reloadApp: () => void;
}

const AppContext = createContext<AppContextValue>({
  db: null,
  loading: true,
  error: null,
  settings: DEFAULT_SETTINGS,
  pendingAttempt: null,
  refreshPendingAttempt: async () => {},
  updateSettings: async () => {},
  reloadApp: () => {},
});

function applyThemeAndScale(settings: AppSettings) {
  const root = document.documentElement;
  root.setAttribute('data-font-scale', settings.fontScale);

  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = settings.theme === 'dark' || (settings.theme === 'system' && prefersDark);
  root.classList.toggle('dark', isDark);
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<AppDatabase | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [pendingAttempt, setPendingAttempt] = useState<Attempt | null>(null);
  const [bootNonce, setBootNonce] = useState(0);

  const boot = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const database = await getDatabase();
      const loadedSettings = await database.settings.getAll();
      const inProgress = await database.attempts.getInProgressAttempt();
      applyThemeAndScale(loadedSettings);
      setDb(database);
      setSettings(loadedSettings);
      setPendingAttempt(inProgress);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to open offline database.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void boot();
  }, [boot, bootNonce]);

  useEffect(() => {
    applyThemeAndScale(settings);
    if (settings.theme !== 'system' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => applyThemeAndScale(settings);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [settings]);

  const refreshPendingAttempt = useCallback(async () => {
    if (!db) return;
    const inProgress = await db.attempts.getInProgressAttempt();
    setPendingAttempt(inProgress);
  }, [db]);

  const updateSettings = useCallback(
    async (patch: Partial<AppSettings>) => {
      if (!db) return;
      const next = await db.settings.updateMany(patch);
      setSettings(next);
      applyThemeAndScale(next);
    },
    [db]
  );

  const reloadApp = useCallback(() => {
    setBootNonce((n) => n + 1);
  }, []);

  return (
    <AppContext.Provider
      value={{
        db,
        loading,
        error,
        settings,
        pendingAttempt,
        refreshPendingAttempt,
        updateSettings,
        reloadApp,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  return useContext(AppContext);
}
