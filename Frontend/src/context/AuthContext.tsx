import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  ApiError,
  completeGitHubOAuthRequest,
  completeGoogleOAuthRequest,
  fetchCurrentUser,
  loginUser,
  logoutUser,
  oauthLoginUser,
  registerUser,
  startGitHubOAuth,
  startGoogleOAuth,
  updateCompanyProfile,
} from '../api/client';
import type { AuthUser, CompanyProfile, UserRole } from '../types/domain';

export const AUTH_TOKEN_STORAGE_KEY = 'defineai_auth_token_v1';

export type AuthModalMode = 'login' | 'register';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isAuthLoading: boolean;
  isAuthModalOpen: boolean;
  authModalMode: AuthModalMode;
  openAuthModal: (mode?: AuthModalMode) => void;
  closeAuthModal: () => void;
  setAuthModalMode: (mode: AuthModalMode) => void;
  login: (email: string, password: string, role?: UserRole) => Promise<AuthUser>;
  loginWithOAuth: (provider: 'google' | 'github', role: UserRole) => Promise<AuthUser | null>;
  completeGoogleOAuth: (code: string, state: string) => Promise<AuthUser>;
  completeGitHubOAuth: (code: string, state: string) => Promise<AuthUser>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    company?: string;
  }) => Promise<AuthUser>;
  saveCompanyProfile: (profile: CompanyProfile) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredToken(): string | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    return window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredToken(token: string | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (token) {
      window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(() => readStoredToken());
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(() => Boolean(readStoredToken()));
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('login');

  useEffect(() => {
    let cancelled = false;
    const stored = readStoredToken();
    if (!stored) {
      setIsAuthLoading(false);
      return;
    }

    fetchCurrentUser(stored)
      .then((res) => {
        if (!cancelled) {
          setUser(res.user);
          setToken(stored);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          writeStoredToken(null);
          setToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsAuthLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const openAuthModal = useCallback((mode: AuthModalMode = 'login') => {
    setAuthModalMode(mode);
    setIsAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
  }, []);

  const login = useCallback(async (email: string, password: string, role?: UserRole) => {
    const res = await loginUser({ email, password, role });
    writeStoredToken(res.token);
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const loginWithOAuth = useCallback(
    async (provider: 'google' | 'github', role: UserRole): Promise<AuthUser | null> => {
      if (provider === 'google') {
        const start = await startGoogleOAuth(role);
        if (start.configured && start.authUrl) {
          try {
            window.sessionStorage.setItem('defineai_oauth_provider', 'google');
          } catch {
            // Ignore storage errors
          }
          window.location.assign(start.authUrl);
          return null;
        }
      }
      if (provider === 'github') {
        const start = await startGitHubOAuth(role);
        if (start.configured && start.authUrl) {
          try {
            window.sessionStorage.setItem('defineai_oauth_provider', 'github');
          } catch {
            // Ignore storage errors
          }
          window.location.assign(start.authUrl);
          return null;
        }
      }
      const res = await oauthLoginUser({ provider, role });
      writeStoredToken(res.token);
      setToken(res.token);
      setUser(res.user);
      return res.user;
    },
    []
  );

  const completeGoogleOAuth = useCallback(async (code: string, state: string) => {
    const res = await completeGoogleOAuthRequest({ code, state });
    writeStoredToken(res.token);
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const completeGitHubOAuth = useCallback(async (code: string, state: string) => {
    const res = await completeGitHubOAuthRequest({ code, state });
    writeStoredToken(res.token);
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      role: UserRole;
      company?: string;
    }) => {
      const res = await registerUser(payload);
      writeStoredToken(res.token);
      setToken(res.token);
      setUser(res.user);
      return res.user;
    },
    []
  );

  const logout = useCallback(async () => {
    const currentToken = token;
    writeStoredToken(null);
    setToken(null);
    setUser(null);
    if (currentToken) {
      try {
        await logoutUser(currentToken);
      } catch {
        // Ignore network errors on logout
      }
    }
  }, [token]);

  const saveCompanyProfile = useCallback(
    async (profile: CompanyProfile): Promise<AuthUser> => {
      if (!token) {
        throw new Error('You must be signed in to save company details.');
      }
      const res = await updateCompanyProfile(token, profile);
      setUser(res.user);
      return res.user;
    },
    [token]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(user && token),
      isAuthLoading,
      isAuthModalOpen,
      authModalMode,
      openAuthModal,
      closeAuthModal,
      setAuthModalMode,
      login,
      loginWithOAuth,
      completeGoogleOAuth,
      completeGitHubOAuth,
      register,
      saveCompanyProfile,
      logout,
    }),
    [
      user,
      token,
      isAuthLoading,
      isAuthModalOpen,
      authModalMode,
      openAuthModal,
      closeAuthModal,
      login,
      loginWithOAuth,
      completeGoogleOAuth,
      completeGitHubOAuth,
      register,
      saveCompanyProfile,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
}

export function useOptionalAuth(): AuthContextValue | null {
  return useContext(AuthContext);
}
