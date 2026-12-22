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
} from '../api/client';
import type { AuthUser, UserRole } from '../types/domain';

export const AUTH_TOKEN_STORAGE_KEY = 'defineai_auth_token_v1';

export type AuthModalMode = 'login' | 'register';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isAuthLoading: boolean;
  sessionError: string | null;
  retrySession: () => void;
  refreshSession: () => Promise<AuthUser | null>;
  isAuthModalOpen: boolean;
  authModalMode: AuthModalMode;
  openAuthModal: (mode?: AuthModalMode) => void;
  closeAuthModal: () => void;
  setAuthModalMode: (mode: AuthModalMode) => void;
  login: (email: string, password: string) => Promise<AuthUser>;
  loginWithOAuth: (provider: 'google' | 'github', role: UserRole|'existing') => Promise<AuthUser | null>;
  completeGoogleOAuth: (code: string, state: string) => Promise<AuthUser>;
  completeGitHubOAuth: (code: string, state: string) => Promise<AuthUser>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    company?: string;
  }) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function tokenStorage() {
  return import.meta.env.VITE_APPROVED_PREVIEW === 'true' ? window.sessionStorage : window.localStorage;
}

function readStoredToken(): string | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    return tokenStorage().getItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredToken(token: string | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (token) {
      tokenStorage().setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } else {
      tokenStorage().removeItem(AUTH_TOKEN_STORAGE_KEY);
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

  const [sessionError,setSessionError]=useState<string|null>(null);
  const [sessionRevision,setSessionRevision]=useState(0);
  const retrySession=useCallback(()=>{setSessionError(null);setSessionRevision(x=>x+1);},[]);
  const refreshSession=useCallback(async()=>{
    const stored=readStoredToken();
    if(!stored)return null;
    try {
      const {user:next}=await fetchCurrentUser(stored);
      if(readStoredToken()===stored){setUser(next);setToken(stored);setSessionError(null);}
      return next;
    }catch(err){
      if(err instanceof ApiError&&err.status===401&&readStoredToken()===stored){writeStoredToken(null);setToken(null);setUser(null);}
      throw err;
    }
  },[]);
  useEffect(() => {
    let cancelled=false;
    const stored=readStoredToken();
    if(!stored){setIsAuthLoading(false);setUser(null);setToken(null);return;}
    setIsAuthLoading(true);setSessionError(null);
    fetchCurrentUser(stored).then(res=>{
      if(!cancelled&&readStoredToken()===stored){setUser(res.user);setToken(stored);}
    }).catch(err=>{
      if(cancelled||readStoredToken()!==stored)return;
      if(err instanceof ApiError&&err.status===401){writeStoredToken(null);setToken(null);setUser(null);}
      else setSessionError('Unable to restore your session. Your sign-in is saved; please retry when the connection returns.');
    }).finally(()=>{if(!cancelled)setIsAuthLoading(false);});
    return()=>{cancelled=true;};
  },[sessionRevision]);
  useEffect(()=>{
    const onStorage=(e:StorageEvent)=>{if(e.key===AUTH_TOKEN_STORAGE_KEY){setIsAuthLoading(Boolean(readStoredToken()));setUser(null);setToken(readStoredToken());retrySession();}};
    const onPageShow=(e:PageTransitionEvent)=>{if(e.persisted){setIsAuthLoading(Boolean(readStoredToken()));setUser(null);setToken(readStoredToken());retrySession();}};
    window.addEventListener('storage',onStorage);
    window.addEventListener('pageshow',onPageShow);
    return()=>{window.removeEventListener('storage',onStorage);window.removeEventListener('pageshow',onPageShow);};
  },[retrySession]);

  const openAuthModal = useCallback((mode: AuthModalMode = 'login') => {
    setAuthModalMode(mode);
    setIsAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await loginUser({ email, password });
    writeStoredToken(res.token);
    setToken(res.token);
    setUser(res.user);
    setSessionError(null);
    setIsAuthLoading(false);
    return res.user;
  }, []);

  const loginWithOAuth = useCallback(
    async (provider: 'google' | 'github', role: UserRole|'existing'): Promise<AuthUser | null> => {
      try { sessionStorage.removeItem('defineai_google_link_state');sessionStorage.removeItem('defineai_github_link_state'); } catch { /* storage unavailable */ }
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
      if(role==='existing')throw new Error('This sign-in provider is not configured.');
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
    setSessionError(null);
    setIsAuthLoading(false);
    return res.user;
  }, []);

  const completeGitHubOAuth = useCallback(async (code: string, state: string) => {
    const res = await completeGitHubOAuthRequest({ code, state });
    writeStoredToken(res.token);
    setToken(res.token);
    setUser(res.user);
    setSessionError(null);
    setIsAuthLoading(false);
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

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(user && token),
      isAuthLoading,
      sessionError, retrySession, refreshSession,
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
      logout,
    }),
    [
      user,
      token,
      isAuthLoading,
      sessionError, retrySession, refreshSession,
      isAuthModalOpen,
      authModalMode,
      openAuthModal,
      closeAuthModal,
      login,
      loginWithOAuth,
      completeGoogleOAuth,
      completeGitHubOAuth,
      register,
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
