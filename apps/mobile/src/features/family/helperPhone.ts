// "Call Amit" (FR-FAM-5): the number a helper shows the person they help. Only those two can read it
// (supabase/migrations/20261223120000_helper_phones.sql), so it isn't part of sync: it is asked for
// where it is shown, and kept on the phone so that the call works offline.
import { useEffect } from 'react';
import { e164, mobileDigits } from '@/auth/phoneCode';
import { supabase } from '@/lib/supabase';
import { type HelperPhone, nextTurn, isTurn, useHelperPhones } from './helperPhoneStore';
import type { Family, Member } from './model';
import { ask, type Result } from './server';

/** Quiet when offline: the last ones stay */
export async function loadHelperPhones(): Promise<void> {
  const turn = nextTurn();
  try {
    const { data, error } = await supabase
      .from('helper_phones')
      .select('vault_id, member_id, helper_id, phone');
    if (data && !error && isTurn(turn)) useHelperPhones.setState({ rows: data as HelperPhone[] });
  } catch {
    // Offline
  }
}

/** The number `member`'s helper shows them, or null. Never one from a helper before. */
export function useHelperPhone(family: Family | null, member: Member | undefined): string | null {
  const helper = member?.helper?.id;
  const mine = helper !== undefined && [member?.id, helper].includes(family?.me.id);
  useEffect(() => {
    if (mine) void loadHelperPhones();
  }, [mine, helper]);
  return useHelperPhones((s) =>
    mine
      ? (s.rows.find(
          (r) => r.vault_id === family?.id && r.member_id === member?.id && r.helper_id === helper,
        )?.phone ?? null)
      : null,
  );
}

/** Saves the caller's number for someone they help; null removes it */
export async function saveHelperPhone(
  vaultId: string,
  member: string,
  typed: string | null,
): Promise<Result<null>> {
  const digits = typed === null ? null : mobileDigits(typed);
  if (typed !== null && !digits) return { ok: false, reason: 'bad_phone' };
  const res = await ask<null>('helper_phone_set', {
    v: vaultId,
    member,
    number: digits && e164(digits),
  });
  if (res.ok) await loadHelperPhones();
  return res;
}
