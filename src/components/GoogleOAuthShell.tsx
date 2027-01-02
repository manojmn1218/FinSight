import React, { createContext, useContext, useEffect, useState } from 'react';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { api } from '../services/api';

const PLACEHOLDER_CLIENT_ID = 'FINSIGHT_PLACEHOLDER_CLIENT_ID';

function isValidClientId(val: string | null | undefined): val is string {
  if (!val) return false;
  const clean = val.trim();
  return (
    clean.length > 0 &&
    clean !== PLACEHOLDER_CLIENT_ID &&
    !clean.includes('your_google_client_id')
  );
}

interface GoogleConfigContextValue {
  hasGoogleClientId: boolean;
  googleClientId: string;
}

const GoogleConfigCtx = createContext<GoogleConfigContextValue>({
  hasGoogleClientId: false,
  googleClientId: PLACEHOLDER_CLIENT_ID,
});

/**
 * Provides @react-oauth/google initialized from build-time VITE_GOOGLE_CLIENT_ID
 * or dynamically hydrated from backend `/api/auth/config` (`GOOGLE_CLIENT_ID`).
 */
export function GoogleOAuthShell({ children }: { children: React.ReactNode }) {
  const buildTimeId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const [clientId, setClientId] = useState<string>(() =>
    isValidClientId(buildTimeId) ? buildTimeId.trim() : PLACEHOLDER_CLIENT_ID
  );

  const hasValidBuildId = isValidClientId(buildTimeId);

  useEffect(() => {
    if (hasValidBuildId) return;
    let active = true;
    api
      .getAuthConfig()
      .then(res => {
        if (active && isValidClientId(res.googleClientId)) {
          setClientId(res.googleClientId.trim());
        }
      })
      .catch(() => {
        // Fallback info banner guides user when neither .env nor server has a client ID
      });
    return () => {
      active = false;
    };
  }, [hasValidBuildId]);

  const hasGoogleClientId = isValidClientId(clientId);

  return (
    <GoogleConfigCtx.Provider value={{ hasGoogleClientId, googleClientId: clientId }}>
      <GoogleOAuthProvider clientId={clientId}>{children}</GoogleOAuthProvider>
    </GoogleConfigCtx.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useGoogleConfig() {
  return useContext(GoogleConfigCtx);
}
