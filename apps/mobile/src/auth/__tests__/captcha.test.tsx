import { act, render, screen } from '@testing-library/react-native';
import { config } from '@/lib/config';
import { CaptchaHost, captchaToken } from '../captcha';

const set = (captcha: boolean) =>
  Object.assign(config, { captcha, siteUrl: 'https://site.example' });
const say = (data: object) =>
  act(() => {
    const { onMessage } = screen.getByTestId('captcha', { includeHiddenElements: true }).props;
    onMessage({ nativeEvent: { data: JSON.stringify(data) } });
  });

afterEach(() => set(false));

test('off: nothing is asked', async () => {
  set(false);
  await expect(captchaToken()).resolves.toBeUndefined();
});

test('out of sight until there is a box to tick, then the answer', async () => {
  set(true);
  await render(<CaptchaHost />);
  let answer!: Promise<string | undefined>;
  await act(() => {
    answer = captchaToken();
  });
  expect(screen.queryByTestId('captcha')).toBeNull();
  await say({ ask: true });
  expect(screen.getByTestId('captcha')).toBeTruthy();
  await say({ token: 'a-token' });
  await expect(answer).resolves.toBe('a-token');
  expect(screen.queryByTestId('captcha', { includeHiddenElements: true })).toBeNull();
});

test('a page that fails or never answers doesn’t hold up the log-in', async () => {
  set(true);
  jest.useFakeTimers();
  await render(<CaptchaHost />);
  let failed!: Promise<string | undefined>;
  await act(() => {
    failed = captchaToken();
  });
  await say({ failed: true });
  await expect(failed).resolves.toBeUndefined();
  let silent!: Promise<string | undefined>;
  await act(() => {
    silent = captchaToken();
  });
  await act(() => jest.advanceTimersByTime(20_000));
  await expect(silent).resolves.toBeUndefined();
  jest.useRealTimers();
});
