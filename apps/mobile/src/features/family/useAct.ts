import { useState } from 'react';
import { toast, useUi } from '@/ui';
import type { Result } from './server';

/**
 * Runs one server change at a time. `error` holds words for a refusal, to show inside a sheet
 * (a toast would be hidden behind it); `toastErrors` shows them as a toast instead.
 */
export function useAct({ toastErrors = false } = {}) {
  const { t } = useUi();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState<string | null>(null);

  async function act<T>(fn: () => Promise<Result<T>>, onDone?: (data: T) => void) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setReason(null);
    const res = await fn();
    setBusy(false);
    if (res.ok) return onDone?.(res.data);
    setReason(res.reason);
    const words = t(`family.error.${res.reason}`);
    if (toastErrors) toast({ message: words });
    else setError(words);
  }
  return { busy, error, setError, reason, act };
}
