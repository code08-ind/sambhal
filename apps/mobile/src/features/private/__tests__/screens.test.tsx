// Extra-private screens (Stitch Batch 8) with a memory database and the server calls stood in
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { eq } from 'drizzle-orm';
import { router } from 'expo-router';
import { randomBytes as nodeRandom } from 'node:crypto';
import { useSession } from '@/auth/session';
import { documents, items, outbox, vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { ItemDetailScreen } from '@/features/items/ItemDetailScreen';
import { search } from '@/features/search/model';
import { supabase } from '@/lib/supabase';
import { memoryDb } from '@/test/memoryDb';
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
} from '../crypto';
import { IntroScreen } from '../IntroScreen';
import { usePrivateKey } from '../key';
import { savePdf } from '../native';
import { OpenScreen } from '../OpenScreen';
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
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn(), auth: {} } }));
jest.mock('@/sync/runner', () => ({ syncNow: jest.fn(async () => undefined) }));
jest.mock('../native', () => ({ savePdf: jest.fn(async () => undefined), printHtml: jest.fn() }));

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
      'Search inside its papers',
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
      screen.getByText('Locked on your phones. Not in search, the web or family vaults.'),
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

describe('the other phone', () => {
  /** The server, as the other phone sees it: a request that a new phone reveals once offered */
  function serverWith(phone: ReturnType<typeof newPhoneKeys>, revealed = phone) {
    let offered: { offer_public: string; offer_nonce: string } | null = null;
    rpc.mockImplementation(async (name: string, args: Record<string, string>) => {
      if (name === 'key_requests_open')
        return {
          data: [
            {
              id: 'req-1',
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

  it('answers first, and asks before sending the key, with the number made from both phones', async () => {
    usePrivateKey.setState({ key: newAccountKey(random), userId: USER });
    const phone = newPhoneKeys(random);
    const offer = serverWith(phone);
    await show(<ApproveHost />);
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
      request: 'req-1',
      answer_box: expect.stringMatching(/^v1\./),
    });
    expect(useToast.getState().toast?.message).toBe(
      'Your new phone can open your private things now.',
    );
  });

  it('a key that is not the one committed to is turned down, and nothing is asked', async () => {
    usePrivateKey.setState({ key: newAccountKey(random), userId: USER });
    serverWith(newPhoneKeys(random), newPhoneKeys(random));
    await show(<ApproveHost />);
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('key_request_decline', { request: 'req-1' }),
    );
    expect(screen.queryByText('A new phone wants your private things')).toBeNull();
    expect(rpc).not.toHaveBeenCalledWith('key_request_answer', expect.anything());
  });

  it('“No” sends nothing', async () => {
    usePrivateKey.setState({ key: newAccountKey(random), userId: USER });
    serverWith(newPhoneKeys(random));
    await show(<ApproveHost />);
    await screen.findByText('A new phone wants your private things');
    await press("No, it isn't me");
    expect(rpc).toHaveBeenCalledWith('key_request_decline', { request: 'req-1' });
    expect(rpc).not.toHaveBeenCalledWith('key_request_answer', expect.anything());
  });
});
