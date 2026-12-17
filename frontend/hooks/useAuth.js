'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/services/api';

export function useAuth({ redirectIfUnauth = true } = {}) {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const data = await api.me();
      setUser(data.user);
    } catch {
      setUser(null);
      if (redirectIfUnauth) {
        router.replace('/login');
      }
    } finally {
      setLoading(false);
    }
  }, [redirectIfUnauth, router]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { user, loading, refresh };
}
