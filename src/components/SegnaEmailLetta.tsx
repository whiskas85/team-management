'use client';

import { useEffect } from 'react';
import { segnaEmailLetta } from '@/actions/caselle';

/** L'email si è vista davvero: da adesso è letta. */
export function SegnaEmailLetta({ c, f, u }: { c: string; f: string; u: number }) {
  useEffect(() => {
    segnaEmailLetta(c, f, u).catch(() => null);
  }, [c, f, u]);
  return null;
}
