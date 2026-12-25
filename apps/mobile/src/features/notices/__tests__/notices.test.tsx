import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';
import i18n from '@/lib/i18n';
import { NoticeCard } from '../NoticeCard';
import { checkNotices, current, type Notice, useNotices } from '../notices';

const mockLimit = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({ select: () => ({ order: () => ({ limit: () => mockLimit() }) }) }),
  },
}));
jest.mock('@/lib/config', () => {
  const real = jest.requireActual('@/lib/config');
  real.config.siteUrl = 'https://sambhal.example';
  return real;
});

const LATER = '2099-01-01T00:00:00Z';
const notice = (over: Partial<Notice> = {}): Notice => ({
  id: 'n1',
  kind: 'policy',
  title_en: 'Our privacy policy changes on 1 March',
  title_hi: 'हमारी गोपनीयता नीति 1 मार्च से बदल रही है',
  body_en: 'What is new',
  body_hi: 'क्या नया है',
  page: 'privacy',
  ends_at: LATER,
  ...over,
});

beforeEach(async () => {
  jest.clearAllMocks();
  mockLimit.mockResolvedValue({ data: [], error: null });
  useNotices.setState({ notices: [], checkedAt: 0, read: [] });
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

it('shows one from the server until OK is pressed', async () => {
  mockLimit.mockResolvedValue({ data: [notice()], error: null });
  await render(<NoticeCard />);
  expect(await screen.findByText('Our privacy policy changes on 1 March')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'OK' }));
  expect(screen.queryByText('Our privacy policy changes on 1 March')).toBeNull();
  useNotices.setState({ checkedAt: 0 });
  await act(checkNotices); // the server still sends it
  expect(screen.queryByText('Our privacy policy changes on 1 March')).toBeNull();
});

it('is in the person’s language, with the page that says more', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await i18n.changeLanguage('hi');
  useNotices.setState({ notices: [notice()], checkedAt: Date.now() });
  await render(<NoticeCard />);
  expect(screen.getByText('क्या नया है')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'और पढ़ें' }));
  expect(openURL).toHaveBeenCalledWith('https://sambhal.example/hi/privacy?from=app');
});

it('puts a problem first and drops what is over', () => {
  const list = [
    notice(),
    notice({ id: 'n2', kind: 'problem' }),
    notice({ id: 'n3', ends_at: '2020-01-01T00:00:00Z' }),
  ];
  expect(current({ notices: list, read: [] }).map((n) => n.id)).toEqual(['n2', 'n1']);
});

it('keeps the last ones when offline, and doesn’t ask again within half an hour', async () => {
  useNotices.setState({ notices: [notice()] });
  mockLimit.mockResolvedValue({ data: null, error: { code: '' } });
  await checkNotices();
  expect(useNotices.getState().notices).toHaveLength(1);
  mockLimit.mockResolvedValue({ data: [], error: null });
  await checkNotices();
  await checkNotices();
  expect(mockLimit).toHaveBeenCalledTimes(2);
});
