import { coverageEnd } from '@sambhal/shared';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { pickToday } from '@/test/pickToday';
import { useSession } from '@/auth/session';
import { useAddSheet } from '@/features/capture/actions';
import { eq } from 'drizzle-orm';
import { claims, items, vaults } from '@/db/schema';
import { agenda } from '@/features/home/agenda';
import { createRenewal, getRenewal } from '@/features/renewals/model';
import { saveRow } from '@/sync/local';
import type { Db } from '@/db/types';
import i18n from '@/lib/i18n';
import { memoryDb } from '@/test/memoryDb';
import { useToast } from '@/ui';
import { CoverageFormScreen } from '../CoverageFormScreen';
import { ItemDetailScreen } from '../ItemDetailScreen';
import { ItemFormScreen } from '../ItemFormScreen';
import { ItemsScreen } from '../ItemsScreen';
import {
  createItem,
  deleteItem,
  getItem,
  listItems,
  noFilters,
  saveCoverage,
  setArchived,
} from '../model';
import { useItemFilters } from '../useItems';

let mockDb: Db;
jest.mock('@/db/client', () => ({
  get db() {
    return mockDb;
  },
}));
jest.mock('@/data/changes', () => ({
  ...jest.requireActual('@/data/changes'),
  useToday: () => '2026-12-05', // the designs' "today"
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));
jest.mock('@/sync/runner', () => ({ useSyncRunner: jest.fn(), syncNow: jest.fn() }));

const TODAY = '2026-12-05';
const USER = '11111111-1111-4111-8111-111111111111';
const VAULT = '22222222-2222-4222-8222-222222222222';
let n = 0;
const makeId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

function add(
  name: string,
  fields: Record<string, unknown>,
  cov?: { starts: string; months?: number; ends?: string },
) {
  const id = createItem(mockDb, VAULT, { name, category: 'appliance', ...fields }, makeId);
  if (cov) {
    saveCoverage(
      mockDb,
      { id, vault_id: VAULT },
      {
        kind: 'warranty',
        starts_on: cov.starts,
        ends_on: cov.ends ?? coverageEnd(cov.starts, cov.months ?? 12),
      },
      undefined,
      makeId,
    );
  }
  return id;
}

function seed() {
  return {
    fridge: add(
      'Samsung 253L Fridge',
      { room: 'Kitchen', store_name: 'Croma', purchase_date: '2024-12-26' },
      { starts: '2024-12-26', months: 24 },
    ),
    washer: add(
      'LG Washing Machine',
      {
        room: 'Utility area',
        store_name: 'Croma',
        purchase_date: '2026-11-28',
        price_paise: 3299000,
        model: 'FHM1408BDL',
      },
      { starts: '2026-11-28', months: 24 },
    ),
    ac: add(
      'Voltas 1.5T AC',
      { room: 'Living room', store_name: 'Vijay Sales' },
      { starts: '2023-04-02', months: 12 },
    ),
  };
}

async function inLanguage(language: 'en' | 'hi') {
  await act(async () => {
    await i18n.changeLanguage(language);
  });
}

it('draws only the start of a long list (NFR-1)', async () => {
  for (let i = 0; i < 500; i++) add(`Thing ${i}`, { room: 'Store room' });
  await render(<ItemsScreen />);
  expect(screen.getByText('Thing 0')).toBeTruthy();
  expect(screen.queryByText('Thing 200')).toBeNull();
});

beforeEach(async () => {
  jest.clearAllMocks();
  n = 0;
  mockDb = memoryDb();
  mockDb
    .insert(vaults)
    .values({
      id: VAULT,
      kind: 'personal',
      name: 'Me',
      owner_id: USER,
      created_at: 'x',
      updated_at: 'x',
      server_seq: 1,
    })
    .run();
  useSession.setState({ session: { user: { id: USER } } as never, ready: true });
  useItemFilters.setState({
    filters: { status: 'all', categories: [], rooms: [], vault: 'both', sort: 'expiry' },
  });
  await inLanguage('en');
});

describe('Items list', () => {
  it('shows the empty state with a way to add', async () => {
    await render(<ItemsScreen />);
    expect(
      screen.getByText('Nothing here yet. Add a bill so you can claim later.'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Add your first bill' }));
    expect(useAddSheet.getState().open).toBe(true); // scan, upload or type it in
  });

  it('groups items by room with their status', async () => {
    seed();
    await render(<ItemsScreen />);
    expect(screen.getAllByRole('header').map((h) => h.props.children)).toEqual(
      expect.arrayContaining(['Kitchen', 'Utility area', 'Living room']),
    );
    expect(
      screen.getByRole('button', {
        name: /Samsung 253L Fridge, Croma · 26 Dec 2024, 20 days left/,
      }),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /LG Washing Machine.*Covered/ })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /Voltas 1.5T AC.*Expired/ })).toBeOnTheScreen();
  });

  it('sorted by price is one list, without rooms', async () => {
    seed();
    useItemFilters.setState({ filters: { ...noFilters, sort: 'price' } });
    await render(<ItemsScreen />);
    expect(screen.queryByText('Kitchen')).toBeNull();
    const names = screen
      .getAllByRole('button', { name: /^(LG|Samsung|Voltas) / })
      .map((b) => String(b.props.accessibilityLabel).split(' ')[0]);
    expect(names).toHaveLength(3);
    expect(names[0]).toBe('LG'); // the only one with a price
  });

  it('filters by status from the bar', async () => {
    seed();
    await render(<ItemsScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Expired' }));
    expect(screen.getByText('Voltas 1.5T AC')).toBeOnTheScreen();
    expect(screen.queryByText('LG Washing Machine')).toBeNull();
  });

  it('applies room filters from the sheet, counting matches first', async () => {
    seed();
    await render(<ItemsScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Filters' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Kitchen' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Show 1 item' }));
    expect(screen.getByText('Samsung 253L Fridge')).toBeOnTheScreen();
    expect(screen.queryByText('LG Washing Machine')).toBeNull();
    expect(screen.getByRole('button', { name: 'Filters, 1' })).toBeOnTheScreen();
  });

  it('keeps sold items apart, behind Show', async () => {
    seed();
    mockDb.update(items).set({ status: 'sold' }).run();
    await render(<ItemsScreen />);
    expect(screen.getByText('Sold, given away and archived (3)')).toBeOnTheScreen();
    expect(screen.queryByText('LG Washing Machine')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Show' }));
    expect(screen.getByRole('button', { name: /LG Washing Machine.*Sold/ })).toBeOnTheScreen();
  });

  it('is in Hindi', async () => {
    seed();
    await inLanguage('hi');
    await render(<ItemsScreen />);
    expect(screen.getByRole('radio', { name: 'जल्द ख़त्म' })).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: /Samsung 253L Fridge, Croma · 26 दिसं 2024, 20 दिन बाकी/ }),
    ).toBeOnTheScreen();
  });
});

describe('Add item', () => {
  it('needs a real name and the date, and guesses the category', async () => {
    await render(<ItemFormScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getAllByRole('alert').map((a) => a.props.children)).toEqual([
      'Write what it is, like "LG Fridge"',
      'Pick the date you bought it',
    ]);
    await fireEvent.changeText(screen.getByLabelText('What is it?'), 'asdfgh');
    await pickToday();
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(listItems(mockDb, TODAY)).toHaveLength(0);

    await fireEvent.changeText(screen.getByLabelText('What is it?'), 'Havells Room Heater');
    expect(screen.getByRole('radio', { name: 'Other' })).toBeChecked();
    await fireEvent.changeText(screen.getByLabelText('What is it?'), 'Samsung fridge');
    expect(screen.getByRole('radio', { name: 'Appliances' })).toBeChecked();

    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    const [saved] = listItems(mockDb, TODAY);
    expect(saved).toMatchObject({ name: 'Samsung fridge', category: 'appliance', lead: null });
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/items/[id]',
      params: { id: saved?.id },
    });
  });

  it('saves the price and a 2-year warranty from the purchase date', async () => {
    await render(<ItemFormScreen />);
    await fireEvent.changeText(screen.getByLabelText('What is it?'), 'Havells Room Heater');
    await pickToday();
    await fireEvent.changeText(screen.getByLabelText('Price (₹)'), '₹3,499');
    await fireEvent.press(screen.getByRole('radio', { name: '2 years' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    const [saved] = listItems(mockDb, TODAY);
    expect(saved).toMatchObject({ price_paise: 349900, purchase_date: TODAY });
    expect(saved?.lead).toMatchObject({
      kind: 'warranty',
      starts_on: TODAY,
      ends_on: '2028-12-04',
    });
  });

  it('explains a price it cannot read', async () => {
    await render(<ItemFormScreen />);
    await fireEvent.changeText(screen.getByLabelText('What is it?'), 'Heater');
    await pickToday();
    await fireEvent.changeText(screen.getByLabelText('Price (₹)'), 'about 3k');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter the price in rupees, like 3,499');
    expect(listItems(mockDb, TODAY)).toHaveLength(0);
  });

  it('is in Hindi and Simple Mode', async () => {
    await inLanguage('hi');
    await render(<ItemFormScreen />);
    expect(screen.getByRole('header')).toHaveTextContent('चीज़ जोड़ें');
    expect(screen.getByRole('radio', { name: '2 साल' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'सेव करें' })).toBeOnTheScreen();
  });
});

describe('Duplicate warning', () => {
  // seed() has LG Washing Machine, Croma, 28 Nov 2026, ₹32,990
  const type = async (name: string, store = ' croma ') => {
    await render(<ItemFormScreen draft={{ ...draft, fields: filled(store) }} />);
    await fireEvent.changeText(screen.getByLabelText('Item name'), name);
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  };
  const draft = {
    source: 'upload' as const,
    fileUri: null,
    mime: 'application/pdf' as const,
    name: '',
    pages: 0,
    bytes: 0,
    sha: '',
    previewUri: null,
    text: 'x',
    read: 'read' as const,
    duplicate: null,
  };
  const filled = (store: string) => ({
    store: { value: store, confidence: 'high' as const },
    date: { value: '2026-11-28', confidence: 'high' as const },
    total: { value: 3299000, confidence: 'high' as const },
  });

  it('warns about the same shop, date and amount, and can save anyway', async () => {
    seed();
    const before = listItems(mockDb, TODAY).length;
    await type('lg washing machine');
    expect(screen.getByText('4 key details match a saved bill.')).toBeOnTheScreen();
    expect(listItems(mockDb, TODAY)).toHaveLength(before);
    await fireEvent.press(screen.getByRole('button', { name: 'Save anyway' }));
    expect(listItems(mockDb, TODAY)).toHaveLength(before + 1);
  });

  it('opens the saved one instead', async () => {
    const { washer } = seed();
    const before = listItems(mockDb, TODAY).length;
    await type('Washer');
    expect(screen.getByText('3 key details match a saved bill.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Open saved item' }));
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/items/[id]',
      params: { id: washer },
    });
    expect(listItems(mockDb, TODAY)).toHaveLength(before);
  });

  it('says nothing when the shop differs', async () => {
    seed();
    const before = listItems(mockDb, TODAY).length;
    await type('LG Washing Machine', 'Vijay Sales');
    expect(listItems(mockDb, TODAY)).toHaveLength(before + 1);
  });
});

describe('Edit item', () => {
  it('changes details and lists the coverages', async () => {
    const { washer } = seed();
    await render(<ItemFormScreen itemId={washer} />);
    expect(screen.getByLabelText('Name')).toHaveDisplayValue('LG Washing Machine');
    expect(screen.getByLabelText('Price (₹)')).toHaveDisplayValue('32,990');
    expect(screen.getByText('Covered until 27 Nov 2028')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Serial'), 'sn123');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(getItem(mockDb, washer, TODAY)?.item).toMatchObject({
      serial_no: 'sn123',
      model: 'FHM1408BDL',
      price_paise: 3299000,
    });
    expect(router.back).toHaveBeenCalled();
  });
});

describe('Item detail', () => {
  it('shows the stats and the warranty with days left', async () => {
    const { washer } = seed();
    await render(<ItemDetailScreen id={washer} />);
    expect(screen.getByRole('header', { name: 'LG Washing Machine' })).toBeOnTheScreen();
    expect(screen.getByText('28 Nov 2026')).toBeOnTheScreen();
    expect(screen.getByText('₹32,990')).toBeOnTheScreen();
    expect(screen.getByText('723')).toBeOnTheScreen();
    expect(screen.getByText('Covered until 27 Nov 2028')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', {
        name: 'Warranty: 723 days left, until 27 Nov 2028, 99 percent remaining.',
      }),
    ).toBeOnTheScreen();
  });

  it('shows a part warranty in years', async () => {
    const { washer } = seed();
    saveCoverage(
      mockDb,
      { id: washer, vault_id: VAULT },
      {
        kind: 'part_warranty',
        part_name: 'Motor',
        starts_on: '2026-11-28',
        ends_on: coverageEnd('2026-11-28', 120),
      },
    );
    await render(<ItemDetailScreen id={washer} />);
    expect(screen.getByText('Motor (part warranty)')).toBeOnTheScreen();
    expect(screen.getByText('9 yrs left')).toBeOnTheScreen();
  });

  it('marks an item sold from the actions sheet', async () => {
    const { washer } = seed();
    await render(<ItemDetailScreen id={washer} />);
    await fireEvent.press(screen.getByRole('button', { name: 'More' }));
    await fireEvent.press(
      screen.getByRole('button', { name: 'Mark as sold. Reminders for this item stop' }),
    );
    expect(getItem(mockDb, washer, TODAY)?.item.status).toBe('sold');
    expect(
      screen.getByText(/Marked as Sold on .*Reminders for this item are off\./),
    ).toBeOnTheScreen();
  });

  it('asks before deleting, then goes back', async () => {
    const { washer } = seed();
    await render(<ItemDetailScreen id={washer} />);
    await fireEvent.press(screen.getByRole('button', { name: 'More' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Delete item' }));
    expect(screen.getByText('Delete LG Washing Machine?')).toBeOnTheScreen();
    expect(getItem(mockDb, washer, TODAY)).not.toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
    expect(getItem(mockDb, washer, TODAY)).toBeNull();
    expect(router.back).toHaveBeenCalled();
  });

  it('offers to add a warranty when there is none', async () => {
    const id = add('Havells Room Heater', {});
    await render(<ItemDetailScreen id={id} />);
    expect(screen.getByText('No warranty added yet')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Add coverage' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/items/[id]/coverage', params: { id } });
  });
});

describe('Add coverage', () => {
  it('adds a 10-year part warranty from the purchase date', async () => {
    const { washer } = seed();
    await render(<CoverageFormScreen itemId={washer} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Part warranty' }));
    await fireEvent.press(screen.getByRole('radio', { name: '10 yr' }));
    expect(screen.getByRole('radio', { name: 'Purchase date (28 Nov 2026)' })).toBeChecked();
    expect(screen.getByText('Covered until 27 Nov 2036 · 3645 days')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Save coverage' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter which part is covered');
    await fireEvent.changeText(screen.getByLabelText('Part name'), 'Motor');
    await fireEvent.press(screen.getByRole('button', { name: 'Save coverage' }));
    expect(getItem(mockDb, washer, TODAY)?.coverages).toContainEqual(
      expect.objectContaining({ kind: 'part_warranty', part_name: 'Motor', ends_on: '2036-11-27' }),
    );
  });

  it('works out a return window', async () => {
    const { washer } = seed();
    await render(<CoverageFormScreen itemId={washer} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Return window' }));
    expect(screen.getByRole('radio', { name: '7 days' })).toBeChecked();
    expect(screen.getByText('Return closes today, 5 Dec 2026')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: '30 days' }));
    expect(screen.getByText('Return closes 28 Dec 2026 · 23 days left')).toBeOnTheScreen();
  });

  it('edits and deletes an existing coverage', async () => {
    const { washer } = seed();
    const [cov] = getItem(mockDb, washer, TODAY)?.coverages ?? [];
    await render(<CoverageFormScreen itemId={washer} coverageId={cov?.id} />);
    expect(screen.getByRole('radio', { name: '2 yr' })).toBeChecked();
    await fireEvent.press(screen.getByRole('button', { name: 'Delete coverage' }));
    expect(getItem(mockDb, washer, TODAY)?.coverages).toHaveLength(0);
  });

  it('starts on 1 year, with its chip selected', async () => {
    const { washer } = seed();
    await render(<CoverageFormScreen itemId={washer} kind="amc" />);
    expect(screen.getByRole('radio', { name: '1 yr' })).toBeChecked();
    expect(screen.getByText(/Covered until 27 Nov 2027/)).toBeOnTheScreen();
  });

  it('says what is wrong with a last day before the start', async () => {
    const mixer = add('Mixer', { purchase_date: '2026-12-01' });
    const cover = saveCoverage(
      mockDb,
      { id: mixer, vault_id: VAULT },
      { kind: 'insurance', starts_on: '2026-11-01', ends_on: '2026-11-20' },
      undefined,
      makeId,
    );
    await render(<CoverageFormScreen itemId={mixer} coverageId={cover} />);
    await fireEvent.press(screen.getByRole('radio', { name: /^Purchase date/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save coverage' }));
    expect(screen.getByRole('alert')).toHaveTextContent('The last day must be after the start');
    expect(router.back).not.toHaveBeenCalled();
  });
});

describe('Deleting an item', () => {
  it('takes its renewals and claims along, so nothing keeps reminding', () => {
    const { washer } = seed();
    const renewal = createRenewal(mockDb, VAULT, {
      kind: 'amc',
      title: 'Washer AMC',
      item_id: washer,
      due_on: '2027-01-10',
      repeat: null,
    });
    const alone = createRenewal(mockDb, VAULT, {
      kind: 'puc',
      title: 'PUC',
      due_on: '2027-01-10',
      repeat: null,
    });
    const claim = saveRow(mockDb, 'claims', {
      id: makeId(),
      vault_id: VAULT,
      item_id: washer,
      status: 'open',
      opened_on: TODAY,
    });
    deleteItem(mockDb, washer);
    expect(getRenewal(mockDb, renewal, TODAY)).toBeNull();
    expect(getRenewal(mockDb, alone, TODAY)).not.toBeNull();
    expect(
      mockDb.select().from(claims).where(eq(claims.id, claim.id)).get()?.deleted_at,
    ).toBeTruthy();
  });

  it('an archived item keeps its renewals but they go quiet', () => {
    const { washer } = seed();
    createRenewal(mockDb, VAULT, {
      kind: 'amc',
      title: 'Washer AMC',
      item_id: washer,
      due_on: '2026-12-20',
      repeat: null,
    });
    const has = () => agenda(mockDb, TODAY).some((e) => e.renewal?.title === 'Washer AMC');
    expect(has()).toBe(true);
    setArchived(mockDb, washer, true);
    expect(has()).toBe(false);
  });
});

it('archives from a swipe, with Undo', async () => {
  const id = createItem(mockDb, VAULT, { name: 'Old TV', category: 'electronics' });
  await render(<ItemsScreen />);
  // Drawn at the first drag, not for every card in the list
  expect(screen.queryByRole('button', { name: 'Archive', includeHiddenElements: true })).toBeNull();
  // To the side; down is a scroll
  const touch = (x: number, y: number, t: number) => ({
    nativeEvent: { touches: [{}], pageX: x, pageY: y, timestamp: t },
    touchHistory: {
      numberActiveTouches: 1,
      indexOfSingleActiveTouch: 0,
      mostRecentTimeStamp: t,
      touchBank: [
        {
          touchActive: true,
          startPageX: 300,
          startPageY: 100,
          startTimeStamp: 1,
          currentPageX: x,
          currentPageY: y,
          currentTimeStamp: t,
          previousPageX: 300,
          previousPageY: 100,
          previousTimeStamp: 1,
        },
      ],
    },
  });
  const row = () => {
    let at = screen.getByRole('button', { name: /^Old TV/ }).parent;
    while (at && !at.props.onMoveShouldSetResponderCapture) at = at.parent;
    return at!.props;
  };
  row().onStartShouldSetResponderCapture(touch(300, 100, 1));
  expect(row().onMoveShouldSetResponderCapture(touch(280, 180, 20))).toBe(false);
  expect(row().onMoveShouldSetResponderCapture(touch(240, 184, 40))).toBe(false);
  await act(async () => row().onResponderGrant(touch(240, 184, 40)));
  await fireEvent.press(
    screen.getByRole('button', { name: 'Archive', includeHiddenElements: true }),
  );
  await waitFor(() => expect(getItem(mockDb, id, TODAY)?.item.archived_at).toBeTruthy());
  await act(async () => useToast.getState().toast?.action?.onPress());
  expect(getItem(mockDb, id, TODAY)?.item.archived_at).toBeNull();
});
