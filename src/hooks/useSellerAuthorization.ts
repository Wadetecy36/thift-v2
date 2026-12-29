import { useCallback, useEffect, useState } from 'react';
import { useFirebaseAuth } from '../context/FirebaseAuthContext';
import { useMarketplace } from '../context/MarketplaceContext';
import {
  checkCurrentSellerAuthorization,
  SellerAuthorizationStatus,
} from '../lib/supabase/seller';

export function useSellerAuthorization() {
  const { user: firebaseUser, loading: authLoading } = useFirebaseAuth();
  const { catalogSource } = useMarketplace();
  const [status, setStatus] = useState<SellerAuthorizationStatus>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const refresh = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    if (catalogSource !== 'supabase') {
      // Fail closed outside Supabase-backed auth so ordinary browsers cannot
      // unlock seller management without a verified backend authorization check.
      setStatus(firebaseUser ? 'denied' : 'unauthenticated');
      setErrorMessage(null);
      return;
    }

    if (authLoading) {
      setStatus('loading');
      setErrorMessage(null);
      return;
    }

    if (!firebaseUser) {
      setStatus('unauthenticated');
      setErrorMessage(null);
      return;
    }

    let cancelled = false;
    setStatus('loading');
    setErrorMessage(null);

    checkCurrentSellerAuthorization()
      .then((res) => {
        if (cancelled) return;
        setStatus(res.status);
      })
      .catch(() => {
        if (cancelled) return;
        setStatus('error');
        setErrorMessage(
          'We could not verify your store-management permissions right now. Please try again.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [catalogSource, authLoading, firebaseUser, attempt]);

  return {
    status,
    isAuthorizedSeller: status === 'authorized',
    errorMessage,
    refresh,
  };
}
