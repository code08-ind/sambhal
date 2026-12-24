import { readBill } from '@sambhal/shared';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { pickToday } from '@/test/pickToday';
import { useSession } from '@/auth/session';
import { vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { ItemFormScreen } from '@/features/items/ItemFormScreen';
import { getItem, listItems } from '@/features/items/model';
import { createRenewal, listRenewals } from '@/features/renewals/model';
import { RenewalFormScreen } from '@/features/renewals/RenewalFormScreen';
import i18n from '@/lib/i18n';
import { memoryDb } from '@/test/memoryDb';
import { useToast } from '@/ui';
import { runCapture, useAddSheet } from '../actions';
import { useIncomingFile } from '../CaptureHost';
import { documentsFor } from '../documents';
import { type CaptureDraft, captureFile, saveNewItem, useCapture } from '../draft';
import * as native from '../native';
import { ShareScreen } from '../ShareScreen';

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
jest.mock('@/sync/runner', () => ({ useSyncRunner: jest.fn(), syncNow: jest.fn() }));
jest.mock('../native', () => ({
  ...jest.requireActual('../native'),
  ownCopy: jest.fn((file: { uri: string }) => ({ ...file, uri: 'file:///cache/copy' })),
  scanPages: jest.fn(),
  pickBillFile: jest.fn(),
  pagesToPdf: jest.fn(async () => 'file:///cache/scan.pdf'),
  readImageText: jest.fn(async () => ''),
  sha256: jest.fn(async () => 'a'.repeat(64)),
  fileInfo: jest.fn(() => ({ bytes: 1000, data: new Uint8Array() })),
  keepFile: jest.fn((_u: string, name: string) => `file:///docs/bills/${name}`),
  openFile: jest.fn(),
  fileExists: jest.fn(() => true),
}));
const m = jest.mocked(native);

const USER = '11111111-1111-4111-8111-111111111111';
const VAULT = '22222222-2222-4222-8222-222222222222';
const TODAY = '2026-12-05';
const CROMA = `croma\nGSTIN: 27AAACI5524J1ZK\nDate: 28 Nov 2026\nLG Washing Machine\nGrand Total: Rs. 32,990.00`;

const draftFrom = (over: Partial<CaptureDraft> = {}): CaptureDraft => ({
  source: 'scan',
  fileUri: 'file:///cache/scan.pdf',
  mime: 'application/pdf',
  name: 'Scan.pdf',
  pages: 1,
  bytes: 1000,
  sha: 'a'.repeat(64),
  previewUri: 'file:///p1.jpg',
  fields: {},
  text: null,
  read: 'read',
  duplicate: null,
  ...over,
});

beforeEach(async () => {
  jest.clearAllMocks();
  m.readImageText.mockResolvedValue('');
  m.sha256.mockResolvedValue('a'.repeat(64));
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
  useCapture.setState({ draft: null });
  useToast.setState({ toast: null });
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

describe('Check details', () => {
  it('fills the model, serial number and warranties, and saves the other things ticked', async () => {
    const text = `Croma
Invoice Date: 28 Nov 2026
Description  Qty  Amount
LG Double Door Refrigerator GL-S292RDSX  1  30,000.00
Serial No: 411PRXY0A123
Usha Table Fan  1  2,000.00
Warranty 1 year, compressor 10 years
Grand Total  32,000.00`;
    const draft = draftFrom({ fields: readBill(text, TODAY), text });
    await render(<ItemFormScreen draft={draft} />);
    expect(screen.getByLabelText('Price (₹)')).toHaveDisplayValue('30,000');
    expect(screen.getByDisplayValue('GL-S292RDSX')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('411PRXY0A123')).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: '1 year' })).toBeChecked();
    expect(screen.getByText('Your bill says 1 year. Please check.')).toBeOnTheScreen();
    expect(screen.getByText('1 more thing on this bill')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Usha Table Fan, ₹2,000' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    const saved = listItems(mockDb, TODAY);
    expect(saved).toHaveLength(2);
    const fridge = saved.find((i) => /LG/.test(i.name))!;
    expect(fridge).toMatchObject({ model: 'GL-S292RDSX', serial_no: '411PRXY0A123' });
    expect(getItem(mockDb, fridge.id, TODAY)?.coverages).toHaveLength(2);
    expect(saved.find((i) => /Usha/.test(i.name))).toMatchObject({
      price_paise: 200000,
      store_name: 'Croma',
      purchase_date: '2026-11-28',
      notes: `On the same bill as ${fridge.name}.`,
    });
  });

  it('starts from what was read on the bill and saves the bill with the item', async () => {
    const draft = draftFrom({
      fields: {
        store: { value: 'Croma', confidence: 'high' },
        date: { value: '2026-11-28', confidence: 'high' },
        total: { value: 3299000, confidence: 'high' },
        brand: { value: 'LG', confidence: 'low' },
      },
    });
    useCapture.setState({ draft });
    await render(<ItemFormScreen draft={draft} />);
    expect(screen.getByRole('header')).toHaveTextContent('Check details');
    expect(screen.getByText('We read this from your bill. Please check it.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Store')).toHaveDisplayValue('Croma');
    expect(screen.getByLabelText('Price (₹)')).toHaveDisplayValue('32,990');
    expect(screen.getByRole('button', { name: 'Purchase date, 28 Nov 2026' })).toBeOnTheScreen();
    expect(screen.getAllByLabelText('Read from your bill').length).toBeGreaterThan(0);
    expect(screen.getByText('Please check')).toBeOnTheScreen(); // the brand was a guess

    await fireEvent.changeText(screen.getByLabelText('Item name'), 'LG Washing Machine');
    await fireEvent.press(screen.getByRole('radio', { name: '2 years' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    const [item] = listItems(mockDb, TODAY);
    expect(item).toMatchObject({
      name: 'LG Washing Machine',
      source: 'scan',
      store_name: 'Croma',
      price_paise: 3299000,
      category: 'appliance',
    });
    expect(getItem(mockDb, item!.id, TODAY)?.lead?.daysLeft).toBe(723);
    expect(documentsFor(mockDb, { kind: 'item', id: item!.id })).toHaveLength(1);
    expect(useCapture.getState().draft).toBeNull();
    expect(useToast.getState().toast?.message).toBe('Saved. Covered until 27 Nov 2028.');
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/items/[id]',
      params: { id: item!.id },
    });
  });

  it('offers a return window after an online order', async () => {
    const draft = draftFrom({ fields: { store: { value: 'Amazon', confidence: 'high' } } });
    await render(<ItemFormScreen draft={draft} />);
    await fireEvent.changeText(screen.getByLabelText('Item name'), 'boAt Airdopes 141');
    await pickToday();
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    const toast = useToast.getState().toast;
    expect(toast?.message).toBe('Saved. Amazon orders have a return window.');
    toast?.action?.onPress();
    expect(router.push).toHaveBeenCalledWith(
      expect.objectContaining({ params: expect.objectContaining({ kind: 'return_window' }) }),
    );
  });

  it('says when a photo could not be read, and lets the user type instead', async () => {
    await render(<ItemFormScreen draft={draftFrom({ read: 'nothing', source: 'upload' })} />);
    expect(screen.getByText("Couldn't read this photo")).toBeOnTheScreen();
    expect(screen.getByText('This photo is too blurry to read')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Choose another file' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Type details instead' }));
    expect(screen.queryByText('This photo is too blurry to read')).toBeNull();
  });

  it('stops a file that is already saved, with no "Save anyway"', async () => {
    const first = await captureFile(
      mockDb,
      VAULT,
      { uri: 'file:///i.pdf', mime: 'application/pdf', name: 'i.pdf' },
      'upload',
    );
    const id = saveNewItem(
      mockDb,
      first,
      VAULT,
      { name: 'LG Washing Machine', category: 'appliance', store_name: 'Croma' },
      null,
    );
    const again = await captureFile(
      mockDb,
      VAULT,
      { uri: 'file:///i.pdf', mime: 'application/pdf', name: 'i.pdf' },
      'share',
    );
    await render(<ItemFormScreen draft={again} />);
    expect(screen.getByText("You've already saved this bill")).toBeOnTheScreen();
    expect(screen.getByText('Same file')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Save anyway/ })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Open saved item' }));
    expect(router.replace).toHaveBeenCalledWith({ pathname: '/items/[id]', params: { id } });
  });

  it('is in Hindi', async () => {
    await act(async () => {
      await i18n.changeLanguage('hi');
    });
    await render(<ItemFormScreen draft={draftFrom()} />);
    expect(screen.getByRole('header')).toHaveTextContent('डिटेल जाँचें');
  });
});

describe('Add sheet', () => {
  it('reads a scan and opens Check details', async () => {
    m.scanPages.mockResolvedValue(['file:///p1.jpg']);
    m.readImageText.mockResolvedValue(CROMA);
    useAddSheet.getState().show();
    await runCapture('scan', ((k: string) => k) as never);
    expect(useAddSheet.getState().open).toBe(false);
    expect(useCapture.getState().draft?.fields.store?.value).toBe('Croma');
    expect(router.push).toHaveBeenCalledWith('/capture/review');
  });

  it('adds straight to an item from its Documents', async () => {
    const first = await captureFile(
      mockDb,
      VAULT,
      { uri: 'file:///i.pdf', mime: 'application/pdf', name: 'i.pdf' },
      'upload',
    );
    const id = saveNewItem(mockDb, first, VAULT, { name: 'TV', category: 'electronics' }, null);
    m.sha256.mockResolvedValue('b'.repeat(64));
    m.pickBillFile.mockResolvedValue({
      uri: 'file:///card.jpg',
      mime: 'image/jpeg',
      name: 'card.jpg',
    });
    useAddSheet.getState().show({ kind: 'item', id, name: 'TV' });
    await runCapture('upload', ((k: string) => k) as never);
    expect(documentsFor(mockDb, { kind: 'item', id: id })).toHaveLength(2);
    expect(router.push).not.toHaveBeenCalled();
  });

  it('explains when the scanner cannot open', async () => {
    m.scanPages.mockRejectedValue(new Error('no camera'));
    useAddSheet.getState().show();
    await runCapture('scan', ((k: string) => k) as never);
    expect(useAddSheet.getState()).toMatchObject({
      open: true,
      busy: false,
      error: 'capture.scanFailed',
    });
  });
});

describe('Save to Sambhal', () => {
  it('sends a shared PDF to Check details as a new item', async () => {
    useIncomingFile.setState({
      file: { uri: 'file:///in.pdf', mime: 'application/pdf', name: 'Croma_Invoice_28Nov.pdf' },
      clear: jest.fn(),
    });
    await render(<ShareScreen />);
    expect(screen.getByText('Croma_Invoice_28Nov.pdf')).toBeOnTheScreen();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Save and review' }));
    });
    // Not the shared file itself: the phone deletes that one as soon as it is taken in
    expect(useCapture.getState().draft).toMatchObject({
      source: 'share',
      read: 'skipped',
      fileUri: 'file:///cache/copy',
    });
    expect(router.replace).toHaveBeenCalledWith('/capture/review');
    expect(useIncomingFile.getState().file).toBeNull();
  });

  it('adds a shared file to an item that exists', async () => {
    const first = await captureFile(
      mockDb,
      VAULT,
      { uri: 'file:///i.pdf', mime: 'application/pdf', name: 'i.pdf' },
      'upload',
    );
    const id = saveNewItem(
      mockDb,
      first,
      VAULT,
      { name: 'LG Washing Machine', category: 'appliance' },
      null,
    );
    m.sha256.mockResolvedValue('c'.repeat(64));
    useIncomingFile.setState({
      file: { uri: 'file:///card.jpg', mime: 'image/jpeg', name: 'card.jpg' },
      clear: jest.fn(),
    });
    await render(<ShareScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Add to existing item' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'LG Washing Machine' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Add to item' }));
    });
    expect(documentsFor(mockDb, { kind: 'item', id: id })).toHaveLength(2);
    expect(useToast.getState().toast?.message).toBe('Added to LG Washing Machine.');
  });

  it('says when the shared thing is not a bill file', async () => {
    useIncomingFile.setState({ file: 'unsupported', clear: jest.fn() });
    await render(<ShareScreen />);
    expect(
      screen.getByText('Nothing to save. Share a PDF or a photo of a bill.'),
    ).toBeOnTheScreen();
  });
});

describe('Save to Sambhal as a renewal document', () => {
  const share = () =>
    useIncomingFile.setState({
      file: { uri: 'file:///policy.pdf', mime: 'application/pdf', name: 'policy.pdf' },
      clear: jest.fn(),
    });
  const save = (name: string) =>
    act(async () => {
      fireEvent.press(screen.getByRole('button', { name }));
    });

  it('starts a new renewal with the paper, and keeps it on saving', async () => {
    share();
    await render(<ShareScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Renewal document' }));
    expect(screen.getByRole('radio', { name: 'New renewal' })).toBeChecked();
    await save('Save and review');
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/renewals/new',
      params: { bill: '1' },
    });
    await render(<RenewalFormScreen withPaper />);
    expect(screen.getByText('policy.pdf')).toBeOnTheScreen();
    expect(useCapture.getState().draft).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: /^Next due date/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    await save('Save renewal');
    const [r] = listRenewals(mockDb, TODAY);
    expect(documentsFor(mockDb, { kind: 'renewal', id: r!.id })).toHaveLength(1);
  });

  it('joins a renewal that exists, and refuses the same file twice', async () => {
    const id = createRenewal(mockDb, VAULT, {
      kind: 'puc',
      title: 'PUC',
      item_id: null,
      provider: '',
      reference_no: '',
      amount_paise: null,
      due_on: '2027-01-01',
      repeat: null,
      reminder_offsets: null,
    });
    for (const n of [1, 2]) {
      share();
      await render(<ShareScreen />);
      await fireEvent.press(screen.getByRole('radio', { name: 'Renewal document' }));
      await fireEvent.press(screen.getByRole('radio', { name: 'PUC' }));
      await save('Add to renewal');
      expect(documentsFor(mockDb, { kind: 'renewal', id })).toHaveLength(1);
      if (n === 2)
        expect(screen.getByText('This file is already saved in Sambhal.')).toBeOnTheScreen();
    }
  });
});
