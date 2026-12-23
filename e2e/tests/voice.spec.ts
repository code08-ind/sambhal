// Add by voice (FR-CAP-8). The browser's recogniser is replaced by one that "hears" window.say, so
// this checks everything after the phone has turned speech into words.
import type { Page } from '@playwright/test';
import {
  addDays,
  button,
  chooseSetting,
  expect,
  expectHindiOnly,
  expectRows,
  field,
  forceSync,
  longDate,
  newUser,
  radio,
  test,
  text,
  today,
  ymd,
} from '../helpers';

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

test('says it, checks it, saves it', async ({ newApp, account }) => {
  const email = account();
  const page = await newApp();
  await fakeSpeech(page);
  await newUser(page, email);
  await button(page, /^Add new bill/).click();
  await button(page, /^Voice/).click();
  await button(page, 'Start speaking').click();
  await expect(text(page, 'Listening…')).toBeVisible();
  await say(
    page,
    'bought a Sony TV from Reliance Digital yesterday for 54,990 with 1 year warranty',
  );
  const yesterday = addDays(today(), -1);
  for (const s of [
    'Sony TV',
    'Reliance Digital',
    longDate(yesterday),
    '₹54,990',
    '1 year warranty',
  ])
    await expect(text(page, s, true)).toBeVisible();
  await button(page, 'Looks right').click();
  await expect(text(page, 'From what you said. Please check it.')).toBeVisible();
  await expect(field(page, 'Item name')).toHaveValue('Sony TV');
  await expect(field(page, 'Purchase date')).toHaveValue(ymd(yesterday));
  await button(page, 'Save', true).click();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await forceSync(page);
  await expectRows(
    email,
    'items',
    "name || ' ' || source || ' ' || price_paise",
    'Sony TV voice 5499000',
  );
  // Back goes to where they were, not to the microphone
  await button(page, 'Back', true).click();
  await expect(page).toHaveURL(/\/home$/);
});

test('Hindi, after switching language while listening', async ({ newApp, account }) => {
  const email = account();
  const page = await newApp();
  await fakeSpeech(page);
  await newUser(page, email);
  await chooseSetting(page, /^Language/, 'हिंदी');
  await button(page, /नया बिल जोड़ें/).click();
  await button(page, /^बोलकर जोड़ें/).click();
  await expectHindiOnly(page, [email], 'Voice, before', ['English', 'Apple']);
  await radio(page, 'English').click();
  await button(page, 'बोलना शुरू करें').click();
  await radio(page, 'हिंदी').click();
  await expect(text(page, 'सुन रहा है…')).toBeVisible();
  await say(page, 'परसों क्रोमा से पंखा साढ़े तीन हज़ार में लिया दो साल की वारंटी');
  for (const s of ['पंखा', '₹3,500', '2 साल वारंटी']) await expect(text(page, s, true)).toBeVisible();
  await expectHindiOnly(page, [email], 'Voice, after', ['English']);
  await button(page, 'सही है').click();
  await button(page, 'सेव करें', true).click();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await forceSync(page);
  await expectRows(email, 'items', 'name', 'पंखा');
});
