import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  api,
  getStoredAuthToken,
  setStoredAuthToken,
} from '../services/api';
import { translations, type TranslationStrings } from '../i18n/translations';
import type { PreferredLanguage, UserProfile } from '../types/api';

type BackendHealth = 'checking' | 'online' | 'offline';

interface AppContextValue {
  language: PreferredLanguage;
  setLanguage: (lang: PreferredLanguage) => void;
  t: TranslationStrings;
  user: UserProfile | null;
  setUser: (user: UserProfile | null) => void;
  authToken: string | null;
  isAuthenticated: boolean;
  setAuthSession: (token: string, user: UserProfile) => void;
  logout: () => Promise<void>;
  userLoading: boolean;
  backendHealth: BackendHealth;
  recheckHealth: () => Promise<void>;
}

const STORAGE_LANG_KEY = 'matsya_aasara_language';
const STORAGE_USER_ID_KEY = 'matsya_aasara_user_id';

const AppContext = createContext<AppContextValue | undefined>(undefined);

function getInitialLanguage(): PreferredLanguage {
  const stored = window.localStorage.getItem(STORAGE_LANG_KEY);
  if (stored === 'Telugu' || stored === 'English') {
    return stored;
  }
  return 'English';
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<PreferredLanguage>(getInitialLanguage);
  const [user, setUserState] = useState<UserProfile | null>(null);
  const [authToken, setAuthTokenState] = useState<string | null>(() => getStoredAuthToken());
  const [userLoading, setUserLoading] = useState<boolean>(false);
  const [backendHealth, setBackendHealth] = useState<BackendHealth>('checking');

  const setLanguage = useCallback((lang: PreferredLanguage) => {
    setLanguageState(lang);
    window.localStorage.setItem(STORAGE_LANG_KEY, lang);
  }, []);

  const setUser = useCallback((nextUser: UserProfile | null) => {
    setUserState(nextUser);
    if (nextUser) {
      window.localStorage.setItem(STORAGE_USER_ID_KEY, String(nextUser.id));
    } else {
      window.localStorage.removeItem(STORAGE_USER_ID_KEY);
    }
  }, []);

  const setAuthSession = useCallback((token: string, nextUser: UserProfile) => {
    setStoredAuthToken(token);
    setAuthTokenState(token);
    setUserState(nextUser);
    window.localStorage.setItem(STORAGE_USER_ID_KEY, String(nextUser.id));
    if (nextUser.preferred_language === 'Telugu' || nextUser.preferred_language === 'English') {
      setLanguageState(nextUser.preferred_language);
      window.localStorage.setItem(STORAGE_LANG_KEY, nextUser.preferred_language);
    }
  }, []);

  const logout = useCallback(async () => {
    const token = getStoredAuthToken();
    if (token) {
      try {
        await api.logout();
      } catch {
        // Clear local session even if server already expired token
      }
    }
    setStoredAuthToken(null);
    setAuthTokenState(null);
    setUserState(null);
    window.localStorage.removeItem(STORAGE_USER_ID_KEY);
  }, []);

  const recheckHealth = useCallback(async () => {
    setBackendHealth('checking');
    try {
      await api.checkHealth();
      setBackendHealth('online');
    } catch {
      setBackendHealth('offline');
    }
  }, []);

  useEffect(() => {
    void recheckHealth();
  }, [recheckHealth]);

  useEffect(() => {
    let cancelled = false;
    const token = getStoredAuthToken();

    if (token) {
      setUserLoading(true);
      api
        .getMe()
        .then((res) => {
          if (!cancelled && res.user) {
            setUserState(res.user);
            setAuthTokenState(token);
          }
        })
        .catch((err: { status?: number }) => {
          if (!cancelled && err?.status === 401) {
            setStoredAuthToken(null);
            setAuthTokenState(null);
            setUserState(null);
            window.localStorage.removeItem(STORAGE_USER_ID_KEY);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setUserLoading(false);
          }
        });
      return () => {
        cancelled = true;
      };
    }

    // Legacy user ID fallback for non-authenticated prototype profiles
    const savedId = window.localStorage.getItem(STORAGE_USER_ID_KEY);
    if (!savedId) return;
    const numericId = Number(savedId);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      window.localStorage.removeItem(STORAGE_USER_ID_KEY);
      return;
    }

    setUserLoading(true);
    api
      .getUser(numericId)
      .then((res) => {
        if (!cancelled && res.user) {
          setUserState(res.user);
        }
      })
      .catch((err: { status?: number }) => {
        if (!cancelled && err?.status === 404) {
          window.localStorage.removeItem(STORAGE_USER_ID_KEY);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setUserLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = language === 'Telugu' ? 'te' : 'en';
  }, [language]);

  return (
    <AppContext.Provider
      value={{
        language,
        setLanguage,
        t: translations[language],
        user,
        setUser,
        authToken,
        isAuthenticated: Boolean(authToken && user),
        setAuthSession,
        logout,
        userLoading,
        backendHealth,
        recheckHealth,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
