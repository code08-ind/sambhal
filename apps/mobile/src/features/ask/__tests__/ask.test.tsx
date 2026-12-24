import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { eq } from 'drizzle-orm';
import { router } from 'expo-router';
import { coverages, documents, vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { sendNow } from '@/features/backup/engine';
import { useBackup } from '@/features/backup/store';
import { getItem } from '@/features/items/model';
import { saveConsent } from '@/features/settings/account';
import { callFunction } from '@/lib/functions';
import { supabase } from '@/lib/supabase';
import { usePrefs } from '@/prefs/store';
import { seedHome } from '@/test/designSeed';
import { memoryDb } from '@/test/memoryDb';
import { VAULT } from '@/test/renewalSeed';
import { AskScreen } from '../AskScreen';
import { type Answer, termsCoverage } from '../model';
import { useAsk } from '../store';
import { TermsScreen } from '../TermsScreen';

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
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn(async () => ({})), auth: {} } }));
jest.mock('@/lib/functions', () => ({ callFunction: jest.fn() }));
jest.mock('@/sync/runner', () => ({ syncNow: jest.fn(async () => undefined) }));
jest.mock('@/features/backup/engine', () => ({ sendNow: jest.fn(async () => undefined) }));
jest.mock('@/features/settings/account', () => ({
  loadConsents: jest.fn(async () => ({})),
  saveConsent: jest.fn(async () => true),
}));
jest.mock('@/features/voice/native', () => ({
  ...jest.requireActual('@/features/voice/native'),
  voiceAvailable: () => false,
}));
jest.mock('@/features/capture/native', () => ({
  keptFile: () => null,
  fileExists: (uri: string) => uri === 'file:///here.pdf',
  openFile: jest.fn(),
}));

const call = jest.mocked(callFunction);
const press = async (role: 'button' | 'checkbox', name: string | RegExp) =>
  act(async () => void fireEvent.press(screen.getByRole(role, { name })));
let ids: ReturnType<typeof seedHome>;

const covered: Answer = {
  verdict: 'covered',
  text: 'Yes. The motor has ten years.',
  quotes: [{ text: 'The motor is warranted for ten years', document_id: 'card', page: 1 }],
};
const says = (answer: Answer) =>
  call.mockImplementation(async () =>
    Response.json({ outcome: 'ok', job: 'j1', answer, usage: { used: 3, limit: 20 } }),
  );
const asked = () => call.mock.calls.filter((c) => c[1] === 'POST').map((c) => c[2]);

beforeEach(() => {
  jest.clearAllMocks();
  let n = 0;
  mockDb = memoryDb();
  const stamp = { created_at: 'x', updated_at: 'x', server_seq: 1 };
  mockDb
    .insert(vaults)
    .values({ id: VAULT, kind: 'personal', name: 'Me', owner_id: 'me', ...stamp })
    .run();
  ids = seedHome(mockDb, () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`);
  const paper = (id: string, kind: string, state: string) =>
    mockDb
      .insert(documents)
      .values({
        id,
        vault_id: VAULT,
        item_id: ids.washer,
        kind,
        upload_state: state,
        file_key: 'k',
        mime_type: 'application/pdf',
        bytes: 1,
        sha256: id,
        source: 'scan',
        ...stamp,
      } as never)
      .run();
  paper('photo', 'photo', 'uploaded');
  paper('bill', 'invoice', 'uploaded');
  paper('card', 'warranty_card', 'uploaded');
  paper('elsewhere', 'manual', 'pending'); // on another phone
  useAsk.setState({ status: { available: true, used: 2, limit: 20 } });
  useBackup.setState({ status: { available: true } });
  usePrefs.setState({ consents: { ai_processing: true } });
});

it('asks about the papers ticked, and shows the words the answer rests on', async () => {
  says(covered);
  await render(<AskScreen itemId={ids.washer} />);
  expect(screen.queryByText(/Manual/)).toBeNull();
  await press('checkbox', /^Invoice/);
  await press('button', "Who pays for the technician's visit?");
  expect(asked()).toEqual([
    {
      item_id: ids.washer,
      question: "Who pays for the technician's visit?",
      document_ids: ['card'],
    },
  ]);
  expect(screen.getByText('Looks covered')).toBeOnTheScreen();
  expect(screen.getByText('“The motor is warranted for ten years”')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Warranty card, page 1' })).toBeOnTheScreen();
  expect(screen.getByText(/not legal advice/)).toBeOnTheScreen();
  expect(screen.getByText('17 questions left this month')).toBeOnTheScreen();

  await press('button', 'Yes, it helped');
  expect(supabase.rpc).toHaveBeenCalledWith('ai_rate', { job: 'j1', good: true });
  await press('button', 'Start a claim');
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/items/[id]/claim',
    params: { id: ids.washer },
  });
  await press('button', 'Ask another');
  expect(screen.getByText('Try asking')).toBeOnTheScreen();
});

it('not covered: offers a service centre', async () => {
  says({ ...covered, verdict: 'not_covered', text: 'Damage by animals is left out.' });
  await render(<AskScreen itemId={ids.washer} />);
  await fireEvent.changeText(screen.getByLabelText('Ask in English or Hindi'), 'The cat chewed it');
  await press('button', 'Send');
  expect(screen.getByText('Looks not covered')).toBeOnTheScreen();
  await press('button', 'Find a service centre');
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/service-centres',
    params: { brand: 'LG' },
  });
});

it('no answer in the papers: says so in its own words', async () => {
  says({ verdict: 'unclear', text: null, quotes: [] });
  await render(<AskScreen itemId={ids.washer} />);
  await press('button', 'Does a power cut damage count?');
  expect(screen.getByText("Your papers don't say")).toBeOnTheScreen();
  expect(screen.getByText(/We couldn't find words/)).toBeOnTheScreen();
  await press('button', 'Add warranty terms');
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/items/[id]/terms',
    params: { id: ids.washer },
  });
});

it('asks for the consent first, and sends nothing without it', async () => {
  usePrefs.setState({ consents: {} });
  says(covered);
  jest.mocked(saveConsent).mockImplementation(async () => {
    usePrefs.setState({ consents: { ai_processing: true } });
    return true;
  });
  await render(<AskScreen itemId={ids.washer} />);
  await press('button', 'Does a power cut damage count?');
  expect(asked()).toEqual([]);
  await press('button', 'Turn on and ask');
  expect(saveConsent).toHaveBeenCalledWith('ai_processing', true);
  expect(screen.getByText('Looks covered')).toBeOnTheScreen();
});

it.each([
  ['quota', /questions are used up/],
  ['too_fast', /Wait a minute/],
  ['failed', /wasn't counted/],
])('%s: says why there is no answer', async (outcome, words) => {
  call.mockImplementation(async () => Response.json({ outcome, usage: { used: 20, limit: 20 } }));
  await render(<AskScreen itemId={ids.washer} />);
  await press('button', 'Does a power cut damage count?');
  expect(screen.getByText(words)).toBeOnTheScreen();
});

it('offline, and a bill still on its way to the backup', async () => {
  mockDb.update(documents).set({ upload_state: 'pending' }).where(eq(documents.id, 'card')).run();
  call.mockResolvedValue(null);
  await render(<AskScreen itemId={ids.washer} />);
  await press('button', 'Does a power cut damage count?');
  expect(sendNow).toHaveBeenCalledWith([]); // the card isn't on this phone, so it wasn't offered
  expect(asked()).toMatchObject([{ document_ids: ['bill'] }]);
  expect(screen.getByText('Connect to the internet and try again.')).toBeOnTheScreen();
});

it('with nothing to read there is nothing to ask', async () => {
  useBackup.setState({ status: null });
  await render(<AskScreen itemId={ids.washer} />);
  expect(screen.getByText('Nothing to read yet')).toBeOnTheScreen();
  expect(screen.queryByText('Try asking')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Ask in English or Hindi'), 'Is it covered?');
  expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
});

it('keeps pasted terms with the warranty', async () => {
  await render(<TermsScreen itemId={ids.washer} />);
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('Or paste the text'), '  Motor: ten years.  ');
  await press('button', 'Save');
  const cover = termsCoverage(getItem(mockDb, ids.washer, '2026-12-05')!)!;
  expect(mockDb.select().from(coverages).where(eq(coverages.id, cover.id)).get()?.terms_text).toBe(
    'Motor: ten years.',
  );
  expect(router.back).toHaveBeenCalled();
});

it('is only on paid plans: nothing can be asked on the free one', async () => {
  useAsk.setState({ status: { available: true, used: 0, limit: 0 } });
  await render(<AskScreen itemId={ids.washer} />);
  expect(screen.getByText('Answers come with a paid plan')).toBeOnTheScreen();
  expect(screen.queryByRole('checkbox')).toBeNull();
  await press('button', 'See plans');
  expect(router.push).toHaveBeenCalledWith('/plans');
  expect(asked()).toEqual([]);
});
