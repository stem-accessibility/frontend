import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useOptionalAuth } from "../../auth/AuthProvider";
import { DEFAULT_PREFERENCES, fetchPreferences, savePreferences, type Preferences } from "./preferences";

type Value = {
  prefs: Preferences;
  /** True once the saved settings have been read (or there is nobody signed in, so there are none). */
  loaded: boolean;
  /** Save new settings; resolves to the settings the server kept, or throws with a message to show. */
  save: (next: Preferences) => Promise<Preferences>;
};

const PreferencesContext = createContext<Value>({
  prefs: DEFAULT_PREFERENCES,
  loaded: true,
  save: async (next) => next,
});

/** The settings of whoever is signed in. Signed out, or if they cannot be read, the page uses the defaults. */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const auth = useOptionalAuth();
  const userId = auth?.user?.id ?? null;
  const [prefs, setPrefs] = useState<Preferences>(DEFAULT_PREFERENCES);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    if (auth?.isLoading) return;
    if (!userId) {
      setPrefs(DEFAULT_PREFERENCES);
      setLoaded(true);
      return;
    }
    setLoaded(false);
    fetchPreferences()
      .then((p) => alive && setPrefs(p))
      .catch(() => alive && setPrefs(DEFAULT_PREFERENCES))
      .finally(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, [userId, auth?.isLoading]);

  const save = useCallback(async (next: Preferences) => {
    const kept = await savePreferences(next);
    setPrefs(kept);
    return kept;
  }, []);

  const value = useMemo(() => ({ prefs, loaded, save }), [prefs, loaded, save]);
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): Value {
  return useContext(PreferencesContext);
}
