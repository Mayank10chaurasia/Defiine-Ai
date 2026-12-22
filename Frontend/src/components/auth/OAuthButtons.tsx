import { useState } from 'react';
import { ApiError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { AuthUser, UserRole } from '../../types/domain';

interface OAuthButtonsProps {
  role: UserRole|'existing';
  onSuccess: (user: AuthUser) => void;
  onError: (msg: string) => void;
  onPreview?: () => void;
}

export function OAuthButtons({ role, onSuccess, onError, onPreview }: OAuthButtonsProps) {
  const { loginWithOAuth } = useAuth();
  const [loadingProvider, setLoadingProvider] = useState<'google' | 'github' | null>(null);

  const handleOAuth = async (provider: 'google' | 'github') => {
    if (onPreview) { onPreview(); return; }
    setLoadingProvider(provider);
    onError('');
    try {
      const signedInUser = await loginWithOAuth(provider, role);
      if (signedInUser) {
        onSuccess(signedInUser);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        onError(
          err.status === 0
            ? 'Go backend is not reachable on port 8080 right now.'
            : err.message
        );
      } else {
        onError(`Could not sign in with ${provider}.`);
      }
    } finally {
      setLoadingProvider(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-[#eee5e2]" />
        <span className="text-xs font-medium text-[#705b5d]">OR</span>
        <div className="h-px flex-1 bg-[#eee5e2]" />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={loadingProvider !== null}
          onClick={() => void handleOAuth('google')}
          className="inline-flex items-center justify-center gap-2 rounded-full border border-[#c5a09b]/45 bg-white px-4 py-2.5 text-sm font-semibold text-[#281a1c] hover:bg-[#f8f2f0] transition-colors cursor-pointer disabled:opacity-50"
        >
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#EA4335"
              d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"
            />
            <path
              fill="#34A853"
              d="M3.6 7.5l3.2 2.3C7.7 7.6 9.7 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5c-3.7 0-6.9 2.1-8.4 5z"
            />
            <path
              fill="#FBBC05"
              d="M12 21.5c2.5 0 4.6-.8 6.2-2.3l-2.9-2.4c-.8.5-1.8.9-3.3.9-2.5 0-4.6-1.7-5.4-4l-3.2 2.5c1.5 3 4.7 5.3 8.6 5.3z"
            />
            <path
              fill="#4285F4"
              d="M21.1 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.2-1 2.2-2.1 2.9l2.9 2.4c1.7-1.6 2.9-4 2.9-7.6z"
            />
          </svg>
          <span>{loadingProvider === 'google' ? 'Connecting...' : 'Google'}</span>
        </button>

        <button
          type="button"
          disabled={loadingProvider !== null}
          onClick={() => void handleOAuth('github')}
          className="inline-flex items-center justify-center gap-2 rounded-full border border-[#c5a09b]/45 bg-white px-4 py-2.5 text-sm font-semibold text-[#281a1c] hover:bg-[#f8f2f0] transition-colors cursor-pointer disabled:opacity-50"
        >
          <svg className="h-4 w-4 shrink-0 fill-[#281a1c]" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.87 8.36 6.84 9.71.5.09.68-.22.68-.49 0-.24-.01-.89-.01-1.75-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.63.07-.63 1 .07 1.53 1.05 1.53 1.05.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.37-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.31.1-2.72 0 0 .84-.27 2.75 1.05a9.3 9.3 0 0 1 5 0c1.91-1.32 2.75-1.05 2.75-1.05.55 1.41.2 2.46.1 2.72.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.8-4.57 5.05.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.69.49A10.25 10.25 0 0 0 22 12.23C22 6.58 17.52 2 12 2z" />
          </svg>
          <span>{loadingProvider === 'github' ? 'Connecting...' : 'GitHub'}</span>
        </button>
      </div>
    </div>
  );
}
