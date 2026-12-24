// Add by voice when it doesn't go well: nothing heard, the recogniser fails, the bill is already saved
import type { Page } from '@playwright/test';
import {
  addDays,
  button,
  expect,
  expectRows,
  forceSync,
  newUser,
  test,
  text,
  today,
  ymd,
} from '../helpers';

/** The browser's recogniser replaced by one the test drives through window.speaker */
async function fakeSpeech(page: Page) {
  await page.addInitScript(() => {
    class Fake extends EventTarget {
      lang = '';
      start() {
        (window as never as { speaker: Fake }).speaker = this;
        setTimeout(() => this.dispatchEvent(new Event('start')), 0);
      }
      stop() {
        this.dispatchEvent(new Event('end'));
      }
      abort() {
        this.dispatchEvent(Object.assign(new Event('error'), { error: 'aborted', message: '' }));
        this.dispatchEvent(new Event('end'));
      }
    }
    (window as never as { webkitSpeechRecognition: typeof Fake }).webkitSpeechRecognition = Fake;
  });
}
const say = async (page: Page, transcript: string) => {
  await page.evaluate((words) => {
    const { speaker } = window as never as { speaker: EventTarget };
    const result = Object.assign([{ transcript: words, confidence: 0.9 }], { isFinal: true });
    speaker.dispatchEvent(
      Object.assign(new Event('result'), { resultIndex: 0, results: [result] }),
    );
  }, transcript);
  await button(page, /^(Done|हो गया)$/).click();
};
/** The recogniser reports an error code, then ends, as the browser's does */
const fail = (page: Page, error: string) =>
  page.evaluate((code) => {
    const { speaker } = window as never as { speaker: EventTarget };
    speaker.dispatchEvent(Object.assign(new Event('error'), { error: code, message: '' }));
    speaker.dispatchEvent(new Event('end'));
  }, error);
/** Waits until the recogniser is running (the screen says so), so a test can drive it */
const listening = async (page: Page) => {
  await expect(text(page, 'Listening…')).toBeVisible();
  await page.waitForFunction(() => 'speaker' in window);
};
const openVoice = async (page: Page) => {
  await button(page, /^Add new bill/).click();
  await button(page, /^Voice/).click();
};

test('nothing heard, then each kind of recogniser error says what to do, and it can be tried again', async ({
  newApp,
  account,
}) => {
  const page = await newApp();
  await fakeSpeech(page);
  await newUser(page, account());
  await openVoice(page);
  await button(page, 'Start speaking').click();
  await listening(page);

  // It ends without a word, twice: the first time it listens again, a sentence at a time
  const first = await page.evaluateHandle(() => (window as never as { speaker: object }).speaker);
  const end = () =>
    page.evaluate(() =>
      (window as never as { speaker: EventTarget }).speaker.dispatchEvent(new Event('end')),
    );
  await end();
  await page.waitForFunction(
    (old) => (window as never as { speaker: object }).speaker !== old,
    first,
  );
  await end();
  await expect(text(page, /We didn't hear anything/)).toBeVisible();
  await expect(button(page, 'Looks right')).toHaveCount(0);

  const problems: [string, RegExp][] = [
    ['network', /needs the internet to understand speech/],
    ['not-allowed', /can't use the microphone/],
    ['language-not-supported', /can't understand this language yet/],
    ['audio-capture', /That didn't work/],
    ['no-speech', /We didn't hear anything/],
  ];
  for (const [code, message] of problems) {
    await button(page, 'Start speaking').click();
    await listening(page);
    await fail(page, code);
    await expect(text(page, message), code).toBeVisible();
    await expect(button(page, 'Looks right')).toHaveCount(0);
  }

  // After all that, a sentence still works, and the old message is gone
  await button(page, 'Start speaking').click();
  await listening(page);
  await say(page, 'bought a Prestige cooker for 2,400');
  await expect(text(page, 'Prestige cooker', true)).toBeVisible();
  await expect(text(page, /That didn't work|We didn't hear/)).toBeHidden();
  await expect(button(page, 'Looks right')).toBeVisible();
});

test('words with no details in them can be tried again or typed in', async ({
  newApp,
  account,
}) => {
  const page = await newApp();
  await fakeSpeech(page);
  await newUser(page, account());
  await openVoice(page);
  await button(page, 'Start speaking').click();
  await listening(page);
  await say(page, 'hello');
  await expect(text(page, /We couldn't pick out any details/)).toBeVisible();
  await button(page, 'Try again').click();
  await listening(page);
  await say(page, 'bought a Philips iron');
  await expect(text(page, 'Philips iron', true)).toBeVisible();
  await expect(text(page, /We couldn't pick out any details/)).toBeHidden();
});

test('a bill said twice gets the same-bill warning, and saving anyway keeps both', async ({
  newApp,
  account,
}) => {
  const email = account();
  const page = await newApp();
  await fakeSpeech(page);
  await newUser(page, email);
  const sentence = 'bought a Sony TV from Reliance Digital yesterday for 54,990';
  const saveByVoice = async () => {
    await openVoice(page);
    await button(page, 'Start speaking').click();
    await listening(page);
    await say(page, sentence);
    await button(page, 'Looks right').click();
    await button(page, 'Save', true).click();
  };

  await saveByVoice();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await button(page, 'Back', true).click();

  await saveByVoice();
  await expect(text(page, 'This bill may already be saved')).toBeVisible();
  await expect(page).not.toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await forceSync(page);
  await expectRows(email, 'items', 'name', 'Sony TV');
  await button(page, 'Save anyway').click();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await forceSync(page);
  await expectRows(
    email,
    'items',
    "name || ' ' || purchase_date",
    `Sony TV ${ymd(addDays(today(), -1))},Sony TV ${ymd(addDays(today(), -1))}`,
  );
});
