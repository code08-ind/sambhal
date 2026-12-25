import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useSession } from '@/auth/session';
import { profiles, vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { useLetters } from '@/features/ask/store';
import { addClaimUpdate, getClaim, openClaim, timeline } from '@/features/claims/model';
import * as native from '@/features/claims/native';
import { ClaimStatusScreen } from '@/features/claims/ClaimStatusScreen';
import { callFunction } from '@/lib/functions';
import { usePrefs } from '@/prefs/store';
import { seedHome } from '@/test/designSeed';
import { memoryDb } from '@/test/memoryDb';
import { VAULT } from '@/test/renewalSeed';
import { ComplaintScreen } from '../ComplaintScreen';
import { caseOf, type Choices, letterBody, letterHtml, plainMiddle } from '../letter';
import { RefusedScreen } from '../RefusedScreen';

let mockDb: Db;
jest.mock('@/db/client', () => ({
  get db() {
    return mockDb;
  },
}));
jest.mock('@/data/changes', () => ({
  ...jest.requireActual('@/data/changes'),
  useToday: () => '2026-12-05',
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));
jest.mock('@/lib/supabase', () => ({ supabase: { auth: {} } }));
jest.mock('@/lib/functions', () => ({ callFunction: jest.fn() }));
jest.mock('@/sync/runner', () => ({ syncNow: jest.fn(async () => undefined) }));
jest.mock('@/features/settings/account', () => ({
  loadConsents: jest.fn(async () => ({})),
  saveConsent: jest.fn(async () => true),
}));
jest.mock('@/features/claims/native', () => ({
  buildKitPdf: jest.fn(async () => ({ uri: 'file:///letter.pdf', skipped: 0 })),
  sharePdf: jest.fn(async () => undefined),
  openUrl: jest.fn(async () => true),
}));

const USER = '11111111-1111-4111-8111-111111111111';
const call = jest.mocked(callFunction);
const open = jest.mocked(native.openUrl);
const press = async (role: 'button' | 'radio' | 'switch' | 'checkbox', name: string | RegExp) =>
  act(async () => void fireEvent.press(screen.getByRole(role, { name })));
const value = (label: string) => screen.getByLabelText(label).props.value as string;
let claim = '';

beforeEach(() => {
  jest.clearAllMocks();
  let n = 0;
  const makeId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
  mockDb = memoryDb();
  const stamp = { created_at: 'x', updated_at: 'x', server_seq: 1 };
  mockDb
    .insert(vaults)
    .values({ id: VAULT, kind: 'personal', name: 'Me', owner_id: USER, ...stamp })
    .run();
  mockDb
    .insert(profiles)
    .values({ id: USER, display_name: 'Amit Garg', ...stamp } as never)
    .run();
  useSession.setState({ session: { user: { id: USER } } as never, ready: true });
  const ids = seedHome(mockDb, makeId);
  claim = openClaim(
    mockDb,
    { id: ids.fridge, vault_id: VAULT },
    null,
    'Not cooling',
    '2026-11-29',
    makeId,
  );
  addClaimUpdate(
    mockDb,
    { id: claim, vault_id: VAULT, status: 'open' },
    { status: 'rejected', note: 'physical damage.', ticket_no: 'SR-4471023' },
    '2026-12-03',
    makeId,
  );
  useLetters.setState({ status: { available: false } });
  usePrefs.setState({ consents: {} });
});

const wishes: Choices = {
  problem: 'It stopped cooling on 28 Nov',
  wants: 'repair',
  tone: 'firm',
  language: 'en',
};

describe('the letter without AI', () => {
  it('has the facts, the wish and the next step', () => {
    const c = caseOf(mockDb, claim)!;
    const body = letterBody(c, plainMiddle(c, wishes), 'en', { name: 'Amit Garg', phone: '' });
    expect(body).toContain('on 26 Dec 2024 from Croma.');
    expect(body).toContain('It stopped cooling on 28 Nov.');
    expect(body).toContain('on 3 Dec 2026. The reason given was: physical damage. I do not agree');
    expect(body).toContain('free repair');
    expect(body).toContain('(1915)');
    expect(body).toContain('Complaint number: SR-4471023');
    expect(body.endsWith('Yours sincerely,\nAmit Garg')).toBe(true);
    expect(body).not.toMatch(/\{\{|undefined|null/);
  });

  it('in Hindi, polite, and without a name', () => {
    const c = caseOf(mockDb, claim)!;
    const w: Choices = { ...wishes, language: 'hi', tone: 'polite', wants: 'refund' };
    const body = letterBody(c, plainMiddle(c, w), 'hi', null);
    expect(body).toContain('3 दिसं 2026');
    expect(body).toContain('It stopped cooling on 28 Nov।');
    expect(body).not.toContain('1915');
    expect(body.endsWith('भवदीय,')).toBe(true);
  });

  it('is safe to print', () => {
    const html = letterHtml(
      { to: 'A', date: 'B', subject: '<script>', body: 'a & b' },
      [['3 Dec', '<b>']],
      'en',
    );
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('a &amp; b');
    expect(html).not.toContain('<script>');
  });
});

it('marking a claim refused leads to what can be done', async () => {
  await render(<ClaimStatusScreen id={claim} />);
  await press('button', 'What you can do');
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/claims/[id]/refused',
    params: { id: claim },
  });
});

it('shows the refusal, the helpline and the commission', async () => {
  await render(<RefusedScreen claimId={claim} />);
  expect(screen.getByText('Samsung refused this claim on 3 Dec 2026')).toBeOnTheScreen();
  expect(screen.getByText('Complaint SR-4471023 · Reason: physical damage.')).toBeOnTheScreen();
  await press('button', /^2\. Call the National Consumer Helpline/);
  expect(open).toHaveBeenLastCalledWith('tel:1915');
  await press('button', /^3\. File a case/);
  expect(open).toHaveBeenLastCalledWith('https://e-jagriti.gov.in');
  await press('button', 'Draft a complaint');
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/claims/[id]/complaint',
    params: { id: claim },
  });
});

it('writes, lets them change it, sends by email, and notes it on the claim', async () => {
  await render(<ComplaintScreen claimId={claim} />);
  expect(value('What went wrong')).toBe('Not cooling');
  expect(screen.queryByText('Let AI write it')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('What went wrong'), ' ');
  await press('button', 'Write the letter');
  expect(screen.getByText('Say in a few words what went wrong')).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText('What went wrong'), 'It stopped cooling');
  await fireEvent.changeText(screen.getByLabelText('Phone number (optional)'), '98200 00000');
  await press('radio', 'Refund');
  await press('button', 'Write the letter');
  expect(call).not.toHaveBeenCalledWith('ai-complaint-draft', 'POST', expect.anything());

  expect(screen.getByText('To: Customer Care, Samsung')).toBeOnTheScreen();
  expect(value('Subject')).toContain('(SR-4471023)');
  expect(value('Letter')).toContain('asking for a refund');
  expect(value('Letter').endsWith('Amit Garg\n98200 00000')).toBe(true);
  await fireEvent.changeText(screen.getByLabelText('Letter'), 'My own words & more');
  await press('button', 'Send');
  await press('button', 'Email');
  const url = open.mock.lastCall![0];
  expect(url).toContain('mailto:?subject=');
  expect(decodeURIComponent(url)).toContain('&body=My own words & more');

  const d = getClaim(mockDb, claim)!;
  expect(d.claim.status).toBe('rejected');
  expect(d.events.at(-1)).toMatchObject({
    status: 'rejected',
    channel: 'email',
    note: 'Complaint letter sent to the brand',
  });
  expect(timeline(d)[0]).toMatchObject({ key: 'sent', channel: null }); // the claim itself wasn't
  expect(caseOf(mockDb, claim)!.reason).toBe('physical damage.');
});

it('puts the papers and the timeline in the PDF', async () => {
  await render(<ComplaintScreen claimId={claim} />);
  await press('button', 'Write the letter');
  await press('button', 'Send');
  await press('button', 'PDF with your papers');
  expect(jest.mocked(native.buildKitPdf).mock.calls[0]![0]).toContain('Claim timeline');
  await press('checkbox', 'Claim timeline');
  await press('button', 'Send');
  await press('button', 'PDF with your papers');
  expect(jest.mocked(native.buildKitPdf).mock.calls[1]![0]).not.toContain('Claim timeline');
});

describe('with AI', () => {
  beforeEach(() => {
    useLetters.setState({ status: { available: true, used: 1, limit: 20 } });
    usePrefs.setState({ consents: { ai_processing: true } });
  });

  it('uses its words, and never sends the name or number', async () => {
    call.mockImplementation(async (_name: string, method?: string) =>
      Response.json(
        method === 'POST'
          ? {
              outcome: 'ok',
              letter: { subject: 'Refused claim', paragraphs: ['Written by AI.'] },
              usage: { used: 2, limit: 20 },
            }
          : { available: true, used: 1, limit: 20 },
      ),
    );
    await render(<ComplaintScreen claimId={claim} />);
    await fireEvent.changeText(screen.getByLabelText('Phone number (optional)'), '98200 00000');
    await press('button', 'Write the letter');
    expect(call).toHaveBeenCalledWith('ai-complaint-draft', 'POST', {
      claim_id: claim,
      problem: 'Not cooling',
      wants: 'repair',
      tone: 'firm',
      language: 'en',
    });
    expect(value('Letter')).toContain('Written by AI.');
    expect(value('Letter')).toContain('Amit Garg\n98200 00000');
  });

  it.each([[null], [{ outcome: 'failed' }], [{ outcome: 'quota' }]])(
    'gives the plain letter when it fails: %j',
    async (answer) => {
      call.mockImplementation(async () => (answer ? Response.json(answer) : null));
      await render(<ComplaintScreen claimId={claim} />);
      await press('button', 'Write the letter');
      expect(value('Letter')).toContain('I do not agree with this.');
    },
  );
});
