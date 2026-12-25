// AI bill reading (FR-CAP-7): the server's ai-extract sends the bill to the AI and returns what it
// read. Only with the user's consent. Off (and hidden) until the server has an AI key.
import { create } from 'zustand';
import { callFunction, functionRequest } from '@/lib/functions';
import { type BillMime, sendBill } from './native';

interface Found<T> {
  value: T;
  /** 0 to 1 */
  confidence: number;
}
export interface BillReading {
  store_name?: Found<string>;
  store_gstin?: Found<string>;
  purchase_date?: Found<string>;
  total_paise?: Found<number>;
  items: {
    name: string;
    brand: string | null;
    model: string | null;
    serial_no: string | null;
    price_paise: number | null;
    confidence: number;
  }[];
  warranty: { months: number; part_name: string | null; confidence: number }[];
}
export interface AiStatus {
  available: boolean;
  used?: number;
  /** Readings a month, or tries */
  limit?: number;
  /** Tries, on the free plan: they don't come back next month */
  once?: boolean;
}
export type AiOutcome =
  { outcome: 'ok'; fields: BillReading } | { outcome: 'quota' | 'consent_off' | 'failed' };

/** Surer than this, a value gets the sparkle; below it, "Please check" */
export const SURE = 0.8;

/** The server gives this plan none at all */
export const notOnPlan = (s: { available: boolean; limit?: number } | null) =>
  s?.available === true && s.limit === 0;

/** The free plan's tries are used up */
export const triesOver = (s: AiStatus | null) =>
  s?.once === true && (s.used ?? 0) >= (s.limit ?? 0);

export const useAi = create<{ status: AiStatus | null }>(() => ({ status: null }));

export async function loadAiStatus(): Promise<void> {
  const res = await callFunction('ai-extract');
  if (res?.ok) useAi.setState({ status: (await res.json()) as AiStatus });
}

export async function readWithAi(file: { uri: string; mime: BillMime }): Promise<AiOutcome> {
  try {
    const req = await functionRequest('ai-extract');
    if (!req) return { outcome: 'failed' };
    const { status, body } = await sendBill(req.url, req.headers, file);
    const answer = body as {
      outcome?: string;
      fields?: BillReading;
      usage?: { used: number; limit: number; once?: boolean };
    } | null;
    if (status !== 200 || !answer) return { outcome: 'failed' };
    if (answer.usage) useAi.setState({ status: { available: true, ...answer.usage } });
    if (answer.outcome === 'ok' && answer.fields) return { outcome: 'ok', fields: answer.fields };
    return {
      outcome:
        answer.outcome === 'quota' || answer.outcome === 'consent_off' ? answer.outcome : 'failed',
    };
  } catch {
    return { outcome: 'failed' }; // offline
  }
}
