// Extra-private screens (Stitch Batch 8) with a memory database and the server calls stood in
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { eq } from 'drizzle-orm';
import { router } from 'expo-router';
import { randomBytes as nodeRandom } from 'node:crypto';
import { allowScreenCaptureAsync, preventScreenCaptureAsync } from 'expo-screen-capture';
import Storage from 'expo-sqlite/kv-store';
import { useSession } from '@/auth/session';
import { dataChanged } from '@/data/changes';
import { documents, items, outbox, renewals, vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { RenewalFormScreen } from '@/features/renewals/RenewalFormScreen';
import { ItemDetailScreen } from '@/features/items/ItemDetailScreen';
import { search } from '@/features/search/model';
import { supabase } from '@/lib/supabase';
import { handleReminderResponse } from '@/reminders/ReminderHost';
import { memoryDb } from '@/test/memoryDb';
import { Text } from '@/ui';
import { useToast } from '@/ui/Toast';
import { ApproveHost } from '../ApproveHost';
import { CheckCodeScreen, RecoveryCodeScreen } from '../CodeScreens';
import {
  codeGroups,
  lockKey,
  matchNumber,
  newAccountKey,
  newPhoneKeys,
  newRecoveryCode,
  keyId,
  offerKeys,
  sendKey,
  unlockKey,
} from '../crypto';
import { IntroScreen } from '../IntroScreen';
import { usePrivateKey } from '../key';
import { LockGate } from '../LockGate';
import { savePdf } from '../native';
import { NewCodeScreen, NewCodeVerifyScreen } from '../NewCodeScreen';
import { OffHost } from '../OffHost';
import { OpenScreen } from '../OpenScreen';
import { checkOffer, type KeyRequest, offerTo, openWithCode } from '../server';
import { useSetUp } from '../setUpStore';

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
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    dismissTo: jest.fn(),
    canGoBack: () => true,
  },
  Redirect: () => null,
  usePathname: () => '/home',
}));
jest.mock('expo-crypto', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can't use import
  getRandomBytes: (n: number) => new Uint8Array(require('node:crypto').randomBytes(n)),
}));
const mockStore = new Map<string, string>();
jest.mock('@/lib/secureStorage', () => ({
  secureStorage: {
    getItem: async (k: string) => mockStore.get(k) ?? null,
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
  },
}));
jest.mock('@/lib/supabase', () => ({
  supabase: { rpc: jest.fn(), auth: { signInWithOtp: jest.fn(), verifyOtp: jest.fn() } },
}));
jest.mock('@/sync/runner', () => ({ syncNow: jest.fn(async () => undefined) }));
jest.mock('../native', () => ({ savePdf: jest.fn(async () => undefined), printHtml: jest.fn() }));

const auth = supabase.auth as unknown as { signInWithOtp: jest.Mock; verifyOtp: jest.Mock };
const rpc = jest.mocked(supabase.rpc) as unknown as jest.Mock;
const random = (n: number) => new Uint8Array(nodeRandom(n));
const USER = '00000000-0000-0000-0000-00000000000a';
const VAULT = '10000000-0000-0000-0000-000000000001';
const PASSPORT = '20000000-0000-0000-0000-000000000001';
const stamp = {
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  server_seq: 3,
};
const press = async (name: string | RegExp, role: 'button' | 'checkbox' = 'button') =>
  act(async () => void fireEvent.press(screen.getByRole(role, { name })));
const show = async (ui: React.ReactElement) => {
  await render(ui);
  await act(async () => undefined);
};
const item = () => mockDb.select().from(items).where(eq(items.id, PASSPORT)).get()!;

beforeEach(() => {
  jest.clearAllMocks();
  mockStore.clear();
  mockDb = memoryDb();
  mockDb
    .insert(vaults)
    .values({ id: VAULT, kind: 'personal', name: 'Me', owner_id: USER, ...stamp })
    .run();
  mockDb
    .insert(items)
    .values({
      id: PASSPORT,
      vault_id: VAULT,
      name: 'Passport - Amit',
      serial_no: 'Z1234567',
      ...stamp,
    })
    .run();
  useSession.setState({
    ready: true,
    session: { user: { id: USER, email: 'amit.k@gmail.com' } } as never,
  });
  usePrivateKey.setState({ key: null, userId: USER });
  useSetUp.setState({ draft: null, itemId: null });
  rpc.mockResolvedValue({ data: null, error: null });
});

describe('setting it up', () => {
  it('says what it gives and takes, then makes a recovery code', async () => {
    await show(<IntroScreen itemId={PASSPORT} />);
    expect(screen.getByText('Only you can open this')).toBeOnTheScreen();
    expect(screen.getByText('Passport - Amit')).toBeOnTheScreen();
    for (const line of [
      'Finding it in search, even by its name',
      'AI answers',
      'The web dashboard and share links',
      'Sharing with your family vault',
    ])
      expect(screen.getByText(line)).toBeOnTheScreen();
    expect(
      screen.getByText(
        "If you lose your phones and your recovery code, it's gone for good. We can't get it back.",
      ),
    ).toBeOnTheScreen();
    await press('Set up');
    expect(rpc).toHaveBeenCalledWith('private_key_get');
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/items/[id]/private-code',
      params: { id: PASSPORT },
    });
    expect(useSetUp.getState().draft?.code).toMatch(/^(\w{4} ){5}\w{4}$/);
  });

  it('on a phone where it was set up elsewhere, asks for that key first', async () => {
    rpc.mockResolvedValue({ data: { locked: 'v1.x', key_id: '0123456789abcdef' }, error: null });
    await show(<IntroScreen itemId={PASSPORT} />);
    await press('Set up');
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/private/open',
      params: { then: PASSPORT },
    });
  });

  it('shows the code in six groups, to keep on paper, and goes on only once written down', async () => {
    const code = newRecoveryCode(random);
    useSetUp.setState({ draft: { key: newAccountKey(random), code }, itemId: PASSPORT });
    await show(<RecoveryCodeScreen />);
    expect(screen.getByText('Step 1 of 2')).toBeOnTheScreen();
    const g = codeGroups(code);
    expect(screen.getByText(`${g[0]}  ${g[1]}`)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    await press('Save as PDF');
    expect(jest.mocked(savePdf).mock.calls[0]![0]).toContain(`${g[4]} &nbsp; ${g[5]}`);
    await press('I have written it down', 'checkbox');
    await press('Next');
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/items/[id]/private-check',
      params: { id: PASSPORT },
    });
  });

  it('checks two groups, saves the locked key, and makes the thing private', async () => {
    const code = newRecoveryCode(random);
    const g = codeGroups(code);
    useSetUp.setState({ draft: { key: newAccountKey(random), code }, itemId: PASSPORT });
    await show(<CheckCodeScreen />);
    await act(async () => {
      fireEvent.changeText(screen.getByLabelText('3rd group'), g[2]!.toLowerCase());
      fireEvent.changeText(screen.getByLabelText('5th group'), 'ZZZZ');
    });
    await press('Finish');
    expect(screen.getByText("That doesn't match. Look at your code again.")).toBeOnTheScreen();
    expect(rpc).not.toHaveBeenCalled();

    rpc.mockResolvedValue({ data: { outcome: 'saved' }, error: null });
    await act(async () => void fireEvent.changeText(screen.getByLabelText('5th group'), g[4]!));
    await press('Finish');
    expect(rpc).toHaveBeenCalledWith('private_key_save', {
      locked: expect.stringMatching(/^v1\./),
      key_id: expect.stringMatching(/^[0-9a-f]{16}$/),
    });
    expect(usePrivateKey.getState().key).not.toBeNull();
    expect(item().sealed).toBe('pending');
    expect(
      mockDb
        .select()
        .from(outbox)
        .all()
        .map((e) => e.table_name),
    ).toContain('items');
    expect(useToast.getState().toast?.message).toBe('Passport - Amit is extra private now.');
    expect(router.dismissTo).toHaveBeenCalledWith({
      pathname: '/items/[id]',
      params: { id: PASSPORT },
    });
    expect(useSetUp.getState().draft).toBeNull();
  });

  it('when the key is already here, makes it private at once', async () => {
    usePrivateKey.setState({ key: newAccountKey(random), userId: USER });
    await show(<IntroScreen itemId={PASSPORT} />);
    await press('Make it extra private');
    expect(item().sealed).toBe('pending');
    expect(router.back).toHaveBeenCalled();
  });
});

describe('a private thing', () => {
  beforeEach(() => {
    mockDb.update(items).set({ sealed: 'v1.c2VhbGVk' }).where(eq(items.id, PASSPORT)).run();
  });

  it('shows the chip and the note, and can be turned off', async () => {
    await show(<ItemDetailScreen id={PASSPORT} />);
    expect(screen.getByText('Extra private')).toBeOnTheScreen();
    expect(
      screen.getByText(/^Only your phones can read its details and bills\. Not in search/),
    ).toBeOnTheScreen();
    await press('Turn off extra private');
    expect(screen.getByText('Turn off extra private?')).toBeOnTheScreen();
    await act(async () => {
      fireEvent.press(screen.getAllByRole('button', { name: 'Turn off extra private' }).at(-1)!);
    });
    expect(item().sealed).toBeNull();
  });

  it('is not found by search, nor are its bills', async () => {
    mockDb
      .insert(documents)
      .values({
        id: '60000000-0000-0000-0000-000000000001',
        vault_id: VAULT,
        item_id: PASSPORT,
        kind: 'other',
        file_key: 'x',
        mime_type: 'application/pdf',
        bytes: 1,
        sha256: 'a'.repeat(64),
        source: 'scan',
        extracted: { text: 'Republic of India passport' },
        ...stamp,
      })
      .run();
    const found = search(mockDb, 'passport', '2026-12-05');
    expect(found.items).toEqual([]);
    expect(found.documents).toEqual([]);
  });

  it('on a phone without the key, it is locked until opened', async () => {
    mockDb
      .update(items)
      .set({ name: 'Extra private', locked: 1 })
      .where(eq(items.id, PASSPORT))
      .run();
    await show(<ItemDetailScreen id={PASSPORT} />);
    expect(screen.getByText('Extra private thing')).toBeOnTheScreen();
    expect(screen.getByText('Locked on this phone')).toBeOnTheScreen();
    await press('Open');
    expect(router.push).toHaveBeenCalledWith('/private/open');
  });
});

describe('a new phone', () => {
  it('opens them with the recovery code, typed or pasted', async () => {
    const key = newAccountKey(random);
    const code = newRecoveryCode(random);
    rpc.mockResolvedValue({
      data: { locked: lockKey(key, code, USER, random), key_id: keyId(key) },
      error: null,
    });
    await show(<OpenScreen />);
    expect(screen.getByText('Open your private things')).toBeOnTheScreen();
    await act(async () => {
      fireEvent.changeText(
        screen.getByLabelText('Group 1 of the recovery code'),
        'AAAA BBBB CCCC DDDD EEEE FFFF',
      );
    });
    await press('Open');
    expect(
      screen.getByText("That code doesn't open them. Check each group and try again."),
    ).toBeOnTheScreen();

    await act(async () => {
      fireEvent.changeText(
        screen.getByLabelText('Group 1 of the recovery code'),
        code.toLowerCase(),
      );
    });
    await press('Open');
    expect(usePrivateKey.getState().key).toEqual(key);
    expect(useToast.getState().toast?.message).toBe('Your private things are open on this phone.');
  });

  it('or asks the other phone, sending only a commitment, with no number until it answers', async () => {
    rpc.mockResolvedValue({ data: 'req-1', error: null });
    await show(<OpenScreen />);
    await press('Use my other phone instead');
    expect(rpc).toHaveBeenCalledWith('key_request_new', {
      commitment: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
    });
    expect(screen.getByText('Approve this phone')).toBeOnTheScreen();
    expect(screen.queryByText(/^\d{3} \d{3}$/)).toBeNull();
    expect(
      screen.getByText('The number shows here once your other phone answers.'),
    ).toBeOnTheScreen();
  });
});

describe('a new phone, once the other one answers', () => {
  /** The other phone, or a server playing it: offers, and answers with `sent` once revealed */
  function otherPhone(sent: Uint8Array, account = sent) {
    const offer = offerKeys(random);
    let mine: { public_key: string; nonce: string } | null = null;
    let answered = false;
    rpc.mockImplementation(async (name: string, args: Record<string, string>) => {
      if (name === 'key_request_new') return { data: 'req-9', error: null };
      if (name === 'key_request_reveal') mine = args as typeof mine;
      if (name === 'private_key_get')
        return { data: { locked: 'v1.x', key_id: keyId(account) }, error: null };
      if (name !== 'key_request_get') return { data: true, error: null };
      const x = mine && {
        newPublic: mine.public_key,
        newNonce: mine.nonce,
        oldPublic: offer.publicKey,
        oldNonce: offer.nonce,
      };
      return {
        data: {
          state: answered ? 'answered' : x ? 'revealed' : 'offered',
          offer_public: offer.publicKey,
          offer_nonce: offer.nonce,
          answer_box: answered && x ? sendKey(sent, offer, x, USER, random) : null,
        },
        error: null,
      };
    });
    return { answer: () => (answered = true) };
  }
  const poll = () => act(async () => void (await jest.advanceTimersByTimeAsync(3100)));
  const saved = () => mockStore.get(`sambhal.private.${USER}`);

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('keeps the key only after the person says both phones show the number', async () => {
    const key = newAccountKey(random);
    const other = otherPhone(key);
    await show(<OpenScreen />);
    await press('Use my other phone instead');
    await poll();
    expect(screen.getByText(/^\d{3} \d{3}$/)).toBeOnTheScreen();
    other.answer();
    await poll();
    await poll();
    // A server that answers by itself gets no further than this
    expect(usePrivateKey.getState().key).toBeNull();
    expect(saved()).toBeUndefined();
    await press('Yes, both phones show this number');
    expect(usePrivateKey.getState().key).toEqual(key);
    expect(useToast.getState().toast?.message).toBe('Your private things are open on this phone.');
  });

  it('may be told yes first, and waits for the key', async () => {
    const key = newAccountKey(random);
    const other = otherPhone(key);
    await show(<OpenScreen />);
    await press('Use my other phone instead');
    await poll();
    await press('Yes, both phones show this number');
    expect(screen.getByText('Now say yes on your other phone too.')).toBeOnTheScreen();
    expect(usePrivateKey.getState().key).toBeNull();
    other.answer();
    await poll();
    expect(usePrivateKey.getState().key).toEqual(key);
  });

  it('“No” keeps nothing', async () => {
    const other = otherPhone(newAccountKey(random));
    await show(<OpenScreen />);
    await press('Use my other phone instead');
    await poll();
    other.answer();
    await poll();
    await press('No, they are different');
    expect(rpc).toHaveBeenCalledWith('key_request_decline', { request: 'req-9' });
    expect(screen.getByText(/^Nothing was kept/)).toBeOnTheScreen();
    await poll();
    expect(usePrivateKey.getState().key).toBeNull();
    expect(saved()).toBeUndefined();
  });

  it('gives up after 10 minutes by its own clock', async () => {
    otherPhone(newAccountKey(random));
    await show(<OpenScreen />);
    await press('Use my other phone instead');
    await act(async () => void (await jest.advanceTimersByTimeAsync(10 * 60_000 + 4000)));
    expect(screen.getByText('That took too long.')).toBeOnTheScreen();
  });
});

describe('the other phone', () => {
  let request = '';
  let made = 0;
  /** The server, as the other phone sees it: a request that a new phone reveals once offered */
  function serverWith(phone: ReturnType<typeof newPhoneKeys>, revealed = phone) {
    request = `req-${++made}`;
    let offered: { offer_public: string; offer_nonce: string } | null = null;
    rpc.mockImplementation(async (name: string, args: Record<string, string>) => {
      if (name === 'key_requests_open')
        return {
          data: [
            {
              id: request,
              commitment: phone.commitment,
              offer_public: offered?.offer_public ?? null,
              public_key: offered ? revealed.publicKey : null,
              nonce: offered ? revealed.nonce : null,
              created_at: 'x',
            },
          ],
          error: null,
        };
      if (name === 'key_request_offer') offered = { ...args } as typeof offered;
      return { data: true, error: null };
    });
    return () => offered!;
  }
  const offers = () => rpc.mock.calls.filter(([name]) => name === 'key_request_offer').length;
  const question = 'Are you setting up a new phone right now?';

  beforeEach(() => {
    Storage.removeItemSync('sambhal-key-offers');
    usePrivateKey.setState({ key: newAccountKey(random), userId: USER });
  });

  it('asks first, then shows the number made from both phones, and sends the key after a second yes', async () => {
    const phone = newPhoneKeys(random);
    const offer = serverWith(phone);
    await show(<ApproveHost />);
    expect(await screen.findByText(question)).toBeOnTheScreen();
    expect(offers()).toBe(0); // nothing before the tap
    await press('Yes, I am');
    expect(await screen.findByText('A new phone wants your private things')).toBeOnTheScreen();
    const number = matchNumber({
      newPublic: phone.publicKey,
      newNonce: phone.nonce,
      oldPublic: offer().offer_public,
      oldNonce: offer().offer_nonce,
    });
    expect(screen.getByText(number)).toBeOnTheScreen();
    await press("Yes, it's my phone");
    expect(rpc).toHaveBeenCalledWith('key_request_answer', {
      request,
      answer_box: expect.stringMatching(/^v1\./),
    });
    expect(useToast.getState().toast?.message).toBe('Sent. Now tap Yes on your new phone.');
  });

  it('“No” to the first question sends nothing, and it is not asked again', async () => {
    serverWith(newPhoneKeys(random));
    await show(<ApproveHost />);
    await screen.findByText(question);
    await press("No, it isn't me");
    expect(rpc).toHaveBeenCalledWith('key_request_decline', { request });
    await act(async () => undefined);
    expect(screen.queryByText(question)).toBeNull();
    expect(offers()).toBe(0);
  });

  it('a key that is not the one committed to is turned down, and no number is shown', async () => {
    serverWith(newPhoneKeys(random), newPhoneKeys(random));
    await show(<ApproveHost />);
    await screen.findByText(question);
    await press('Yes, I am');
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('key_request_decline', { request }));
    expect(screen.queryByText('A new phone wants your private things')).toBeNull();
    expect(rpc).not.toHaveBeenCalledWith('key_request_answer', expect.anything());
  });

  it('“No” to the number sends nothing', async () => {
    serverWith(newPhoneKeys(random));
    await show(<ApproveHost />);
    await screen.findByText(question);
    await press('Yes, I am');
    await screen.findByText('A new phone wants your private things');
    await press("No, it isn't me");
    expect(rpc).toHaveBeenCalledWith('key_request_decline', { request });
    expect(rpc).not.toHaveBeenCalledWith('key_request_answer', expect.anything());
  });

  it('two thousand requests from the server get one question and no offer', async () => {
    const many = Array.from({ length: 2000 }, (_, i) => ({
      id: `evil-${i}`,
      commitment: newPhoneKeys(random).commitment,
      offer_public: null,
      public_key: null,
      nonce: null,
      created_at: 'x',
    }));
    rpc.mockImplementation(async (name: string) => ({
      data: name === 'key_requests_open' ? many : true,
      error: null,
    }));
    await show(<ApproveHost />);
    expect(await screen.findAllByText(question)).toHaveLength(1);
    expect(offers()).toBe(0);
  });

  it('makes one offer at a time, for 10 minutes, and 5 an hour, also after a restart', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-22T10:00:00Z'));
    try {
      rpc.mockResolvedValue({ data: true, error: null });
      const ask = (id: string): KeyRequest => ({
        id,
        commitment: 'c',
        offer_public: null,
        public_key: null,
        nonce: null,
        created_at: 'x',
      });
      const seen = (id: string) => ({
        ...ask(id),
        offer_public: rpc.mock.calls.findLast(([, a]) => a?.request === id)![1].offer_public,
      });
      expect(await offerTo(ask('1'))).toBe('offered');
      const first = seen('1');
      expect(await checkOffer(first)).toEqual({ is: 'waiting' });
      expect(await offerTo(ask('2'))).toBe('offered');
      expect(await checkOffer(first)).toEqual({ is: 'gone' }); // only the newest
      const second = seen('2');
      now.mockReturnValue(Date.parse('2026-12-22T10:10:01Z'));
      expect(await checkOffer(second)).toEqual({ is: 'gone' });
      for (const id of ['3', '4', '5']) expect(await offerTo(ask(id))).toBe('offered');
      expect(await offerTo(ask('6'))).toBe('too_many');
      expect(JSON.parse(Storage.getItemSync('sambhal-key-offers')!)).toHaveLength(5);
      now.mockReturnValue(Date.parse('2026-12-22T09:00:00Z')); // the clock set back
      expect(await offerTo(ask('6'))).toBe('too_many');
      now.mockReturnValue(Date.parse('2026-12-22T11:10:02Z'));
      expect(await offerTo(ask('6'))).toBe('offered');
    } finally {
      now.mockRestore();
    }
  });
});

describe('a thing the server says is no longer private', () => {
  const held = (extra: object = {}) =>
    mockDb
      .update(items)
      .set({ sealed: 'v1.c2VhbGVk', kept_private: 1, off_seq: 8, ...extra })
      .where(eq(items.id, PASSPORT))
      .run();
  const title = 'Did you turn off extra private for Passport - Amit on your other phone?';

  it('asks, and “Yes” takes it', async () => {
    held();
    usePrivateKey.setState({ key: newAccountKey(random), userId: USER });
    await show(<OffHost />);
    expect(screen.getByText(title)).toBeOnTheScreen();
    await press('Yes, turn it off here too');
    expect(item()).toMatchObject({ sealed: null, kept_private: 2, off_seq: null });
    expect(screen.queryByText(title)).toBeNull();
  });

  it('“No” makes it private again', async () => {
    held();
    usePrivateKey.setState({ key: newAccountKey(random), userId: USER });
    await show(<OffHost />);
    await press('No, keep it private');
    expect(item()).toMatchObject({ sealed: 'pending', kept_private: 1, off_seq: null });
    expect(mockDb.select().from(outbox).get()?.base).toMatchObject({ sealed: null, name: null });
    expect(useToast.getState().toast?.message).toBe('Passport - Amit stays extra private.');
  });

  it('“No” on a phone without the key opens private things first', async () => {
    held({ locked: 1, name: 'Extra private' });
    await show(<OffHost />);
    await press('No, keep it private');
    expect(router.push).toHaveBeenCalledWith('/private/open');
    expect(item().off_seq).toBe(8); // still to be answered
  });
});

it('taking a renewal off a private thing is asked first', async () => {
  mockDb.update(items).set({ sealed: 'v1.x', kept_private: 1 }).run();
  mockDb
    .insert(renewals)
    .values({
      id: 'r1',
      vault_id: VAULT,
      item_id: PASSPORT,
      kind: 'other',
      title: 'Passport renewal',
      due_on: '2027-01-01',
      history: [],
      sealed: 'v1.x',
      ...stamp,
    })
    .run();
  await show(<RenewalFormScreen id="r1" />);
  await act(async () => void fireEvent.press(screen.getByText(/^Passport - Amit/)));
  await act(async () => void fireEvent.press(screen.getByRole('radio', { name: 'None' })));
  await press('Save renewal');
  const title = 'Take this renewal off Passport - Amit?';
  expect(screen.getByText(title)).toBeOnTheScreen();
  const row = () => mockDb.select().from(renewals).get()!;
  expect(row().sealed).toBe('v1.x');
  await press('Take it off');
  expect(row()).toMatchObject({ item_id: null, sealed: null, title: 'Passport renewal' });
  expect(router.back).toHaveBeenCalled();
});

describe('locked on this phone', () => {
  const RENEWAL = '30000000-0000-0000-0000-000000000001';
  const lockedRenewal = () => {
    mockDb.update(items).set({ sealed: 'v1.x', locked: 1 }).run();
    mockDb
      .insert(renewals)
      .values({
        id: RENEWAL,
        vault_id: VAULT,
        item_id: PASSPORT,
        kind: 'other',
        title: 'Extra private',
        due_on: '2026-12-05',
        repeat_unit: 'year',
        repeat_every: 1,
        history: [],
        sealed: 'v1.x',
        locked: 1,
        ...stamp,
      })
      .run();
  };

  it('its screens lead to opening it, and open by themselves afterwards', async () => {
    lockedRenewal();
    await show(
      <LockGate kind="renewal" id={RENEWAL}>
        <Text>The form</Text>
      </LockGate>,
    );
    expect(screen.queryByText('The form')).toBeNull();
    await press('Open');
    expect(router.push).toHaveBeenCalledWith('/private/open');
    await act(async () => {
      mockDb.update(renewals).set({ locked: 0 }).run();
      dataChanged();
    });
    expect(screen.getByText('The form')).toBeOnTheScreen();
  });

  it('“Mark renewed” on a notification does the same', () => {
    lockedRenewal();
    handleReminderResponse('renew', { table: 'renewals', id: RENEWAL, url: '/x' }, USER);
    expect(router.push).toHaveBeenCalledWith('/private/open');
    expect(mockDb.select().from(outbox).all()).toEqual([]);
  });
});

describe('a new recovery code', () => {
  const key = newAccountKey(random);
  beforeEach(() => usePrivateKey.setState({ key, userId: USER }));

  it('comes after a fresh sign-in code', async () => {
    auth.signInWithOtp.mockResolvedValue({ error: null });
    auth.verifyOtp.mockResolvedValue({ error: null });
    await show(<NewCodeScreen />);
    expect(screen.getByText(/amit\.k@gmail\.com/)).toBeOnTheScreen();
    expect(screen.getByText(/^Your old code keeps working for 7 more days/)).toBeOnTheScreen();
    await press('Send the code');
    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      email: 'amit.k@gmail.com',
      options: { shouldCreateUser: false, data: { language: 'en' } },
    });
    expect(router.push).toHaveBeenCalledWith('/private/verify');
    await screen.rerender(<NewCodeVerifyScreen />);
    await act(async () => void fireEvent.changeText(screen.getByTestId('code-input'), '123456'));
    expect(router.replace).toHaveBeenCalledWith('/private/code');
    const { draft, itemId } = useSetUp.getState();
    expect(draft!.key).toEqual(key);
    expect(itemId).toBeNull();
  });

  it('is saved for the same key, once checked; the screen with it can not be captured', async () => {
    const code = newRecoveryCode(random);
    const g = codeGroups(code);
    useSetUp.setState({ draft: { key, code }, itemId: null });
    await show(<RecoveryCodeScreen />);
    expect(preventScreenCaptureAsync).toHaveBeenCalledWith('sambhal-recovery-code');
    await press('I have written it down', 'checkbox');
    await press('Next');
    expect(router.push).toHaveBeenCalledWith('/private/check');
    await screen.rerender(<CheckCodeScreen />);
    expect(allowScreenCaptureAsync).toHaveBeenCalledWith('sambhal-recovery-code');
    await act(async () => {
      fireEvent.changeText(screen.getByLabelText('3rd group'), g[2]!);
      fireEvent.changeText(screen.getByLabelText('5th group'), g[4]!);
    });
    rpc.mockResolvedValueOnce({ data: { outcome: 'sign_in' }, error: null });
    await press('Finish');
    expect(screen.getByText(/^That took too long/)).toBeOnTheScreen();
    rpc.mockResolvedValueOnce({ data: { outcome: 'saved' }, error: null });
    await press('Finish');
    const [name, sent] = rpc.mock.lastCall as [string, { locked: string; key_id: string }];
    expect(name).toBe('private_key_renew');
    expect(sent.key_id).toBe(keyId(key));
    expect(unlockKey(sent.locked, code, USER)).toEqual(key);
    expect(router.dismissTo).toHaveBeenCalledWith('/settings/privacy');
  });

  it('the old code still opens them for a week', async () => {
    const [old, now] = [newRecoveryCode(random), newRecoveryCode(random)];
    rpc.mockResolvedValue({
      data: {
        locked: lockKey(key, now, USER, random),
        key_id: keyId(key),
        older: [lockKey(key, old, USER, random)],
      },
      error: null,
    });
    for (const code of [old, now]) expect(await openWithCode(USER, code)).toBe('opened');
    expect(await openWithCode(USER, newRecoveryCode(random))).toBe('wrong');
  });
});
