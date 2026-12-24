// Every main screen opens with the designs' household in English and Hindi, Standard and Simple Mode:
// no crash, no raw translation key, no English left in Hindi, and every button has a name.
import { InboxScreen } from '@/features/inbox/InboxScreen';
import { PlansScreen } from '@/features/plans/PlansScreen';
import { YourPlanScreen } from '@/features/plans/YourPlanScreen';
import { act, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { useSession } from '@/auth/session';
import { eq } from 'drizzle-orm';
import { items, profiles, vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { StorageFullSheet } from '@/features/backup/BackupHost';
import { BackupScreen } from '@/features/backup/BackupScreen';
import { LargestFilesScreen } from '@/features/backup/LargestFilesScreen';
import { RestoreScreen } from '@/features/backup/RestoreScreen';
import { useBackup } from '@/features/backup/store';
import { AskScreen } from '@/features/ask/AskScreen';
import { TermsScreen } from '@/features/ask/TermsScreen';
import { useAsk } from '@/features/ask/store';
import { CalendarScreen } from '@/features/calendar/CalendarScreen';
import { AddSheet } from '@/features/capture/AddSheet';
import { useAddSheet } from '@/features/capture/actions';
import { ClaimScreen } from '@/features/claims/ClaimScreen';
import { ClaimStatusScreen } from '@/features/claims/ClaimStatusScreen';
import { ComplaintScreen } from '@/features/complaint/ComplaintScreen';
import { RefusedScreen } from '@/features/complaint/RefusedScreen';
import { addClaimUpdate, openClaim } from '@/features/claims/model';
import { FamilyScreen } from '@/features/family/FamilyScreen';
import { JoinSheet } from '@/features/family/JoinSheet';
import { FeedbackScreen } from '@/features/feedback/FeedbackScreen';
import { HandoverScreen } from '@/features/handover/HandoverScreen';
import { HomeScreen } from '@/features/home/HomeScreen';
import { InsightsScreen } from '@/features/insights/InsightsScreen';
import { CoverageFormScreen } from '@/features/items/CoverageFormScreen';
import { ItemDetailScreen } from '@/features/items/ItemDetailScreen';
import { CheckCodeScreen, RecoveryCodeScreen } from '@/features/private/CodeScreens';
import { IntroScreen } from '@/features/private/IntroScreen';
import { HelperPhoneSheet } from '@/features/family/HelperPhoneSheet';
import { PrivateListScreen } from '@/features/private/ListScreen';
import { OpenScreen } from '@/features/private/OpenScreen';
import { useSetUp } from '@/features/private/setUpStore';
import { ItemFormScreen } from '@/features/items/ItemFormScreen';
import { ItemsScreen } from '@/features/items/ItemsScreen';
import { AllowNotificationsScreen } from '@/features/onboarding/AllowNotificationsScreen';
import { ChooseModeScreen } from '@/features/onboarding/ChooseModeScreen';
import { DigestScreen } from '@/features/messages/DigestScreen';
import { EmailEntryScreen } from '@/features/auth/EmailEntryScreen';
import { SignInMethodsScreen } from '@/features/auth/SignInMethodsScreen';
import { VerifyScreen } from '@/features/auth/VerifyScreen';
import { useGoogleSignIn, usePhoneSignIn } from '@/auth/phoneSignIn';
import { useMessages } from '@/features/messages/store';
import { WhatsAppRemindersScreen } from '@/features/messages/WhatsAppRemindersScreen';
import { OwnedTypesScreen } from '@/features/onboarding/OwnedTypesScreen';
import { RenewalDetailScreen } from '@/features/renewals/RenewalDetailScreen';
import { RenewalFormScreen } from '@/features/renewals/RenewalFormScreen';
import { RenewalsScreen } from '@/features/renewals/RenewalsScreen';
import { SearchScreen } from '@/features/search/SearchScreen';
import { ServiceFormScreen } from '@/features/service/ServiceFormScreen';
import { ServiceHistoryScreen } from '@/features/service/ServiceHistoryScreen';
import { AppLockScreen } from '@/features/settings/AppLockScreen';
import { DeleteAccountDialog } from '@/features/settings/DeleteAccountDialog';
import { ExportScreen } from '@/features/settings/ExportScreen';
import { HelpScreen } from '@/features/settings/HelpScreen';
import { PrivacyScreen } from '@/features/settings/PrivacyScreen';
import { ReminderSettingsScreen } from '@/features/settings/ReminderSettingsScreen';
import { SharedLinksScreen } from '@/features/shareLink/SharedLinksScreen';
import { ShareLinkScreen } from '@/features/shareLink/ShareLinkScreen';
import { ServiceCentresScreen } from '@/features/serviceCentres/ServiceCentresScreen';
import { useNear } from '@/features/serviceCentres/near';
import { useServiceCentres } from '@/features/serviceCentres/store';
import { SettingsScreen } from '@/features/settings/SettingsScreen';
import { SimpleThingsScreen, WhatBrokeScreen } from '@/features/simple/SimpleThingsScreen';
import { PleaseUpdateScreen } from '@/features/update/PleaseUpdateScreen';
import { VoiceScreen } from '@/features/voice/VoiceScreen';
import { WelcomeScreen } from '@/features/welcome/WelcomeScreen';
import i18n from '@/lib/i18n';
import { usePrefs } from '@/prefs/store';
import { seedHome } from '../designSeed';
import { memoryDb } from '../memoryDb';
import { VAULT } from '../renewalSeed';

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
  useNavigation: () => ({ reset: jest.fn() }),
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can't use import
  useFocusEffect: (run: () => void) => require('react').useEffect(run, [run]),
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    navigate: jest.fn(),
    canGoBack: () => true,
  },
  useLocalSearchParams: () => ({}),
  usePathname: () => '/home',
}));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ order: async () => ({ data: [], error: null }) }) }),
    }),
    rpc: async () => ({ data: null, error: { message: 'offline' } }),
    auth: { getSession: async () => ({ data: { session: null } }) },
  },
}));

const USER = '11111111-1111-4111-8111-111111111111';
type Ids = ReturnType<typeof seedHome>;
/** A claim on the washing machine that LG refused */
function refused(ids: Ids): string {
  const id = openClaim(
    mockDb,
    { id: ids.washer, vault_id: VAULT },
    null,
    'LG',
    '2026-11-29',
    () => `00000000-0000-4000-9000-${String(++made).padStart(12, '0')}`,
  );
  addClaimUpdate(
    mockDb,
    { id, vault_id: VAULT, status: 'open' },
    { status: 'rejected', note: 'LG', ticket_no: 'LG 1' },
    '2026-12-03',
    () => `00000000-0000-4000-9000-${String(++made).padStart(12, '0')}`,
  );
  return id;
}
let made = 0;
const screens: Record<string, (ids: Ids) => ReactElement> = {
  Welcome: () => <WelcomeScreen />,
  'Choose mode': () => <ChooseModeScreen />,
  'What do you own': () => <OwnedTypesScreen />,
  'Allow notifications': () => <AllowNotificationsScreen />,
  Home: () => <HomeScreen />,
  Items: () => <ItemsScreen />,
  Calendar: () => <CalendarScreen />,
  Family: () => <FamilyScreen />,
  'Join sheet': () => <JoinSheet onClose={jest.fn()} />,
  'Add sheet': () => <AddSheet />,
  Voice: () => <VoiceScreen />,
  'Add item': () => <ItemFormScreen />,
  'Edit item': (i) => <ItemFormScreen itemId={i.washer} />,
  'Item detail': (i) => <ItemDetailScreen id={i.washer} />,
  'Item detail, extra private': (i) => {
    mockDb.update(items).set({ sealed: 'v1.c2VhbGVk' }).where(eq(items.id, i.washer)).run();
    return <ItemDetailScreen id={i.washer} />;
  },
  'Item detail, locked': (i) => {
    mockDb
      .update(items)
      .set({ sealed: 'v1.c2VhbGVk', locked: 1, name: 'Extra private' })
      .where(eq(items.id, i.washer))
      .run();
    return <ItemDetailScreen id={i.washer} />;
  },
  'Extra private': (i) => <IntroScreen itemId={i.washer} />,
  'Recovery code': () => <RecoveryCodeScreen />,
  'Check the code': () => <CheckCodeScreen />,
  'Open private things': () => <OpenScreen />,
  'Private things': (i) => {
    mockDb.update(items).set({ sealed: 'v1.c2VhbGVk' }).where(eq(items.id, i.washer)).run();
    return <PrivateListScreen />;
  },
  'Private things, empty': () => <PrivateListScreen />,
  'Private things, locked': (i) => {
    mockDb
      .update(items)
      .set({ sealed: 'v1.c2VhbGVk', locked: 1 })
      .where(eq(items.id, i.washer))
      .run();
    return <PrivateListScreen />;
  },
  'Your number': () => (
    <HelperPhoneSheet
      vaultId="v"
      member={{ id: 'm', name: 'Amit' }}
      me="Amit"
      saved="+919876543210"
      onClose={jest.fn()}
    />
  ),
  'Add coverage': (i) => <CoverageFormScreen itemId={i.washer} />,
  'Service history': (i) => <ServiceHistoryScreen itemId={i.washer} />,
  'Service form': (i) => <ServiceFormScreen itemId={i.washer} />,
  Handover: (i) => <HandoverScreen itemId={i.washer} />,
  'Share by link': (i) => <ShareLinkScreen itemId={i.washer} />,
  'Shared links': () => <SharedLinksScreen />,
  'Is this covered': (i) => <AskScreen itemId={i.washer} />,
  'Warranty terms': (i) => <TermsScreen itemId={i.washer} />,
  'Service centres': () => <ServiceCentresScreen brand="LG" />,
  'Service centres, not listed': () => <ServiceCentresScreen brand="Havells" />,
  Claim: (i) => <ClaimScreen itemId={i.washer} />,
  'Claim, expired': (i) => <ClaimScreen itemId={i.ac} />,
  'Claim status': (i) => <ClaimStatusScreen id={refused(i)} />,
  'Claim refused': (i) => <RefusedScreen claimId={refused(i)} />,
  Complaint: (i) => <ComplaintScreen claimId={refused(i)} />,
  Renewals: () => <RenewalsScreen />,
  'Renewal detail': (i) => <RenewalDetailScreen id={i.insurance} />,
  'Renewal form': () => <RenewalFormScreen />,
  Search: () => <SearchScreen />,
  Settings: () => <SettingsScreen />,
  'App lock': () => <AppLockScreen />,
  Privacy: () => <PrivacyScreen />,
  Export: () => <ExportScreen />,
  'Reminder settings': () => <ReminderSettingsScreen />,
  Insights: () => <InsightsScreen />,
  'Monthly summary': () => <DigestScreen />,
  'Create account, phone': () => <EmailEntryScreen mode="signUp" initialMethod="phone" />,
  'Phone code': () => <VerifyScreen target={{ kind: 'phone', value: '9876543210' }} mode="logIn" />,
  'Ways to sign in': () => <SignInMethodsScreen />,
  'Add a phone': () => <EmailEntryScreen mode="add" initialMethod="phone" />,
  'Add an email': () => <EmailEntryScreen mode="add" initialMethod="email" />,
  'WhatsApp reminders': () => <WhatsAppRemindersScreen />,
  Backup: () => <BackupScreen />,
  'Largest files': () => <LargestFilesScreen />,
  'Bringing back your bills': () => <RestoreScreen />,
  'Storage full': () => <StorageFullSheet onClose={jest.fn()} />,
  Help: () => <HelpScreen />,
  Feedback: () => <FeedbackScreen />,
  'Delete account': () => <DeleteAccountDialog onClose={jest.fn()} />,
  'Please update': () => <PleaseUpdateScreen />,
  Notifications: () => <InboxScreen />,
  Plans: () => <PlansScreen />,
  'Your plan': () => <YourPlanScreen />,
  'My things': () => <SimpleThingsScreen />,
  'What broke': () => <WhatBrokeScreen />,
};

/** The household's own words, and words that stay in Latin letters in Hindi on purpose */
const OWN = new Set(
  `lg washing machine croma samsung fridge boat airdopes amazon voltas ac vijay sales honda city mh ab acko ack
  car insurance puc certificate ro purifier service health policy star amit garg gmail com kent netflix passport
  gupta electronics fhm bdl kwxy sambhal whatsapp pdf csv zip plus qr english excel google sheets delete amc id tv am pm ios web
  android meta google maps wi fi gb mb kb jpeg abcde fghjk ai apple inr gst upi havells pin family floater en mock sms you example`.split(
    /\s+/,
  ),
);

/** Everything a person can see or a screen reader can say */
function words(node: unknown): string[] {
  if (typeof node === 'string') return [node];
  if (Array.isArray(node)) return node.flatMap(words);
  if (!node || typeof node !== 'object') return [];
  const { props, children } = node as { props: Record<string, unknown>; children: unknown };
  return [
    ...['accessibilityLabel', 'aria-label', 'placeholder', 'accessibilityHint'].flatMap((k) =>
      typeof props[k] === 'string' ? [props[k]] : [],
    ),
    ...words(children),
  ];
}

beforeEach(() => {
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
  useSession.setState({
    session: { user: { id: USER, email: 'amit@gmail.com' } } as never,
    ready: true,
  });
  useAddSheet.setState({ open: true, attachTo: null });
  useNear.setState({ available: true });
  usePhoneSignIn.setState({ on: true });
  useGoogleSignIn.setState({ on: true });
  // No two letters together, so the Hindi check doesn't read the code as English
  useSetUp.setState({
    draft: { key: new Uint8Array(32), code: 'K7Q2 7X4P 9R3T 6H4W 8C8F 2R5S' },
    itemId: '00000000-0000-0000-0000-000000000000',
  });
  useMessages.setState({
    status: {
      email: { available: true, address: 'amit@gmail.com' },
      whatsapp: { available: true },
      digest_on: true,
      digest_language: 'en',
      wa_on: true,
      wa_kinds: ['warranty', 'renewal'],
      linked: true,
      phone: '919800000210',
    },
  });
  useServiceCentres.setState({
    checkedAt: Date.now(),
    rows: [
      {
        id: 1,
        brand: 'LG',
        city: null,
        name: null,
        address: null,
        phone: '1800 000 0000',
        whatsapp: '919800000000',
        url: 'https://example.com',
        verified_at: '2026-12-02',
      },
    ],
  });
  useAsk.setState({ status: { available: true, used: 2, limit: 20 } });
  useBackup.setState({ status: { available: true, used: 222298112, limit: 1073741824 } });
});
afterAll(async () => {
  usePrefs.setState({ uiMode: 'standard' });
  await i18n.changeLanguage('en');
});

describe.each(['en', 'hi'] as const)('in %s', (language) => {
  describe.each(['standard', 'simple'] as const)('%s mode', (uiMode) => {
    it.each(Object.keys(screens))('%s', async (name) => {
      await act(async () => {
        await i18n.changeLanguage(language);
        usePrefs.setState({ uiMode });
      });
      let n = 0;
      const ids = seedHome(
        mockDb,
        () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
      );
      await render(screens[name]!(ids));
      const shown = words(screen.toJSON());
      expect(shown.length).toBeGreaterThan(0);

      const keys = shown.filter((s) => /^[a-z]+[A-Za-z]*(\.[A-Za-z_]+)+$/.test(s.trim()));
      expect(keys).toEqual([]);
      expect(shown.filter((s) => /\{\{|undefined|NaN|\[object/.test(s))).toEqual([]);
      for (const role of ['button', 'switch', 'radio', 'checkbox'] as const) {
        for (const el of screen.queryAllByRole(role)) {
          const name = [el.props.accessibilityLabel, ...words([...el.children])].filter(Boolean);
          expect(name).not.toEqual([]);
        }
      }
      if (language === 'hi') {
        const english = shown
          .map((s) => s.replace(/[a-z-]+(\.[a-z]+)+/g, '')) // web addresses
          .flatMap((s) => s.match(/[A-Za-z]{2,}/g) ?? [])
          .filter((w) => !OWN.has(w.toLowerCase()));
        expect([...new Set(english)]).toEqual([]);
      }
    });
  });
});
