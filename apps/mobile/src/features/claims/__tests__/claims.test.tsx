import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { notificationAsync } from 'expo-haptics';
import { router } from 'expo-router';
import { useSession } from '@/auth/session';
import { profiles, vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { getItem } from '@/features/items/model';
import i18n from '@/lib/i18n';
import { seedHome } from '@/test/designSeed';
import { memoryDb } from '@/test/memoryDb';
import { VAULT } from '@/test/renewalSeed';
import { ClaimScreen } from '../ClaimScreen';
import { ClaimStatusScreen } from '../ClaimStatusScreen';
import { brandOf, claimMessage } from '../kit';
import {
  addClaimUpdate,
  claimCoverage,
  claimsForItem,
  getClaim,
  monthsBetween,
  openClaim,
  recordSent,
  timeline,
} from '../model';
import * as native from '../native';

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
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));
jest.mock('../native', () => ({
  takeFaultPhoto: jest.fn(async () => 'file:///fault.jpg'),
  buildKitPdf: jest.fn(async () => ({ uri: 'file:///cache/kit.pdf', skipped: 0 })),
  photoData: jest.fn(async () => 'data:image/jpeg;base64,AAAA'),
  sharePdf: jest.fn(async () => undefined),
  openUrl: jest.fn(async () => true),
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));

const TODAY = '2026-12-05';
const USER = '11111111-1111-4111-8111-111111111111';
let n = 0;
const makeId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const m = jest.mocked(native);

beforeEach(async () => {
  jest.clearAllMocks();
  n = 0;
  mockDb = memoryDb();
  const stamp = { created_at: 'x', updated_at: 'x', server_seq: 1 };
  mockDb
    .insert(vaults)
    .values({ id: VAULT, kind: 'personal', name: 'Me', owner_id: USER, ...stamp })
    .run();
  mockDb
    .insert(profiles)
    .values({ id: USER, display_name: 'Amit', ...stamp } as never)
    .run();
  useSession.setState({ session: { user: { id: USER } } as never, ready: true });
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

describe('claim rules', () => {
  it('writes the design message in English and Hindi', () => {
    const facts = {
      brand: 'LG',
      name: 'LG Washing Machine',
      model: 'FHM1408BDL',
      serial: '405KWXY01234',
      boughtOn: '2026-11-28',
      store: 'Croma',
      coveredUntil: '2028-11-27',
      fault: "The drum doesn't start after filling water",
    };
    expect(claimMessage(facts, 'en')).toBe(
      "Hello LG Support, my LG Washing Machine (Model: FHM1408BDL, Serial: 405KWXY01234) bought on 28 Nov 2026 at Croma is covered until 27 Nov 2028. The drum doesn't start after filling water. Please schedule a technician visit.",
    );
    expect(claimMessage(facts, 'hi')).toContain('नमस्ते LG सपोर्ट,');
    expect(brandOf({ brand: null, name: 'Voltas 1.5T AC' })).toBe('Voltas');
  });

  it('names no one when the brand is not known, rather than a word from the name', () => {
    const facts = {
      brand: brandOf({ brand: null, name: 'Study table' }),
      name: 'Study table',
      model: null,
      serial: null,
      boughtOn: null,
      store: null,
      coveredUntil: null,
      fault: 'A leg broke',
    };
    expect(claimMessage(facts, 'en')).toMatch(/^Hello, I need help with my Study table\. /);
    expect(claimMessage(facts, 'hi')).toMatch(/^नमस्ते, .*Study table। /);
  });

  it('claims on the live warranty, or shows the expired one', () => {
    const ids = seedHome(mockDb, makeId);
    expect(claimCoverage(getItem(mockDb, ids.washer, TODAY)!)).toMatchObject({ live: true });
    const ac = claimCoverage(getItem(mockDb, ids.ac, TODAY)!);
    expect(ac).toMatchObject({ live: false, coverage: { ends_on: '2024-04-02' } });
    expect(monthsBetween('2024-04-02', TODAY)).toBe(32);
    // A return window is not a warranty to claim on
    expect(claimCoverage(getItem(mockDb, ids.earbuds, TODAY)!)).toEqual({
      coverage: null,
      live: false,
    });
  });

  it('a note on a refused claim keeps the refusal day, and the brand can still change its mind', () => {
    const ids = seedHome(mockDb, makeId);
    const item = getItem(mockDb, ids.washer, TODAY)!.item;
    const id = openClaim(mockDb, item, null, 'Not starting', TODAY, makeId);
    addClaimUpdate(
      mockDb,
      getClaim(mockDb, id)!.claim,
      { status: 'rejected' },
      '2026-12-01',
      makeId,
    );
    addClaimUpdate(
      mockDb,
      getClaim(mockDb, id)!.claim,
      { status: 'rejected', note: 'Sent the complaint letter.' },
      TODAY,
      makeId,
    );
    expect(getClaim(mockDb, id)!.claim).toMatchObject({
      status: 'rejected',
      closed_on: '2026-12-01',
    });
    addClaimUpdate(mockDb, getClaim(mockDb, id)!.claim, { status: 'resolved' }, TODAY, makeId);
    expect(getClaim(mockDb, id)!.claim).toMatchObject({ status: 'resolved', closed_on: TODAY });
  });

  it('tracks a claim from kit sent to resolved', () => {
    const ids = seedHome(mockDb, makeId);
    const item = getItem(mockDb, ids.washer, TODAY)!.item;
    const id = openClaim(mockDb, item, null, 'Not starting', TODAY, makeId);
    recordSent(mockDb, { id, vault_id: VAULT }, 'whatsapp', makeId);
    let d = getClaim(mockDb, id)!;
    expect(timeline(d).map((s) => [s.key, s.state])).toEqual([
      ['sent', 'done'],
      ['technician_visited', 'current'],
      ['resolved', 'todo'],
      ['rejected', 'todo'],
    ]);
    expect(timeline(d)[0]?.channel).toBe('whatsapp');
    addClaimUpdate(
      mockDb,
      d.claim,
      { status: 'technician_visited', note: 'Motor replaced under warranty.' },
      TODAY,
      makeId,
    );
    d = getClaim(mockDb, id)!;
    expect(timeline(d)[2]?.state).toBe('current');
    addClaimUpdate(mockDb, d.claim, { status: 'resolved' }, '2026-12-08', makeId);
    expect(getClaim(mockDb, id)?.claim).toMatchObject({
      status: 'resolved',
      closed_on: '2026-12-08',
    });
  });
});

describe('Claim warranty screens', () => {
  it('goes from what happened to the kit and sends it', async () => {
    const ids = seedHome(mockDb, makeId);
    await render(<ClaimScreen itemId={ids.washer} />);
    expect(screen.getByText('Step 1 of 3 · What happened?')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('alert')).toBeOnTheScreen(); // pick or describe first
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Not starting' }));
    await fireEvent.changeText(
      screen.getByLabelText('Describe in a few words'),
      "Drum doesn't start after filling water",
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Add a photo (optional)' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));

    expect(screen.getByText('Step 2 of 3 · Review claim kit')).toBeOnTheScreen();
    expect(screen.getByLabelText('Serial: 405KWXY01234')).toBeOnTheScreen();
    expect(screen.getByRole('switch', { name: 'Fault photo' })).toBeChecked();
    expect(screen.getByLabelText('Message').props.value).toContain(
      "Not starting: Drum doesn't start after filling water.",
    );
    await fireEvent.press(screen.getByRole('radio', { name: 'हिं' }));
    expect(screen.getByLabelText('Message').props.value).toContain('नमस्ते LG सपोर्ट');

    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Claim kit ready')).toBeOnTheScreen();
    expect(notificationAsync).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'WhatsApp' }));
    expect(m.openUrl).toHaveBeenCalledWith(expect.stringMatching(/^whatsapp:\/\/send\?text=/));
    await fireEvent.press(screen.getByRole('button', { name: 'Share PDF' }));
    expect(m.photoData).toHaveBeenCalledWith('file:///fault.jpg');
    expect(m.buildKitPdf).toHaveBeenCalledWith(
      expect.stringContaining('<img class="photo" src="data:image/jpeg;base64,AAAA"/>'),
      [],
      expect.any(String),
    );
    expect(m.sharePdf).toHaveBeenCalledWith('file:///cache/kit.pdf', 'Share PDF');
    const [claim] = claimsForItem(mockDb, ids.washer);
    expect(getClaim(mockDb, claim!.id)?.events.map((e) => e.channel)).toEqual([
      null,
      'whatsapp',
      'pdf',
    ]);
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/claims/[id]',
      params: { id: claim!.id },
    });
  });

  it('shows the expired case with paid repair options', async () => {
    const ids = seedHome(mockDb, makeId);
    await render(<ClaimScreen itemId={ids.ac} />);
    expect(screen.getByText('Warranty expired 2 Apr 2024')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Expired 2 years 8 months ago. You can still ask the brand for a paid repair.',
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Add an AMC renewal' }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/renewals/new',
      params: { kind: 'amc', itemId: ids.ac },
    });
  });

  it('Claim status: timeline, complaint number, update', async () => {
    const ids = seedHome(mockDb, makeId);
    const item = getItem(mockDb, ids.washer, TODAY)!.item;
    const id = openClaim(mockDb, item, null, 'Not starting', '2026-12-01', makeId);
    recordSent(mockDb, { id, vault_id: VAULT }, 'whatsapp', makeId);
    await render(<ClaimStatusScreen id={id} />);
    expect(screen.getByText('Model FHM1408BDL')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Add the complaint number' }));
    await fireEvent.changeText(screen.getAllByLabelText('Complaint number').at(-1)!, 'LG-SR-88231');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(getClaim(mockDb, id)?.claim.ticket_no).toBe('LG-SR-88231');
    await fireEvent.press(screen.getByRole('button', { name: 'Add update' }));
    await fireEvent.changeText(
      screen.getByLabelText('Note (optional)'),
      'Motor replaced under warranty.',
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Motor replaced under warranty.')).toBeOnTheScreen();
    expect(getClaim(mockDb, id)?.claim.status).toBe('technician_visited');
    await fireEvent.press(screen.getByRole('button', { name: 'Mark resolved' }));
    expect(getClaim(mockDb, id)?.claim.status).toBe('resolved');
  });
});
