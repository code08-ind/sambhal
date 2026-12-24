// The plan this account is on. The server works it out (03_API_DESIGN.md section 10.1); this is the phone's
// copy, so it is right offline too.
import { FREE_ITEM_LIMIT } from '@sambhal/shared';
import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { leaveIfEnded } from '@/auth/ended';
import { useSession } from '@/auth/session';
import { callFunction } from '@/lib/functions';
import type { Plan } from './prices';

export interface PlanStatus {
  plan: Plan;
  /** Plus because the owner of their family vault pays for Family */
  from_family: boolean;
  period: 'month' | 'year' | null;
  paid_until: string | null;
  renews: boolean;
  payment_failed: boolean;
  /** Bought already, starts later. Not in a copy kept by an older app. */
  next?: { plan: Exclude<Plan, 'free'>; starts: string } | null;
}

interface PlanStore {
  status: PlanStatus | null;
  /** On sign-out */
  clear: () => void;
}

export const usePlan = create<PlanStore>()(
  persist((set) => ({ status: null, clear: () => set({ status: null }) }), {
    name: 'sambhal-plan',
    storage: createJSONStorage(() => ({
      getItem: (key) => Storage.getItemSync(key),
      setItem: (key, value) => Storage.setItemSync(key, value),
      removeItem: (key) => {
        Storage.removeItemSync(key);
      },
    })),
  }),
);

export const paid = (s: PlanStatus | null) => !!s && s.plan !== 'free';

/** How many items are backed up on this plan. The server has the last word. */
export const itemLimit = () =>
  paid(usePlan.getState().status) ? Number.MAX_SAFE_INTEGER : FREE_ITEM_LIMIT;

/** Asks the server. True when a plan has just been turned on: what waited can now be backed up. */
export async function loadPlan(): Promise<boolean> {
  const who = useSession.getState().session?.user.id;
  const res = await callFunction('subscription');
  if (res?.status === 401) void leaveIfEnded();
  if (!res?.ok) return false;
  const s = (await res.json()) as PlanStatus;
  // Signed out, or somebody else, while it was asked
  if (!who || useSession.getState().session?.user.id !== who) return false;
  const before = paid(usePlan.getState().status);
  usePlan.setState({
    status: {
      plan: s.plan,
      from_family: s.from_family,
      period: s.period,
      paid_until: s.paid_until,
      renews: s.renews,
      payment_failed: s.payment_failed,
      next: s.next ? { plan: s.next.plan, starts: s.next.starts } : null,
    },
  });
  return !before && paid(s);
}
