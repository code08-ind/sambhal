// When a brand refuses a claim: what can be done, and the letter (FR-CLM-7). Without an AI key the app
// writes the plain letter; the AI's has its own tests (supabase/functions/tests/letter_test.ts).
import {
  addItem,
  button,
  expect,
  expectHindiOnly,
  expectSql,
  field,
  forceSync,
  lit,
  newUser,
  radio,
  test,
  text,
  vaultId,
} from '../helpers';

test('a refused claim leads to a letter, which is noted on the claim', async ({
  newApp,
  account,
  allowError,
}) => {
  // whatsapp:// is right on a phone but has no handler in a browser
  allowError(/Failed to launch 'whatsapp:'/);
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  await addItem(page, { name: 'Samsung Fridge', years: 2 });
  await button(page, 'Claim warranty').click();
  await field(page, 'Describe in a few words').fill('It stopped cooling');
  await button(page, 'Next').click();
  await button(page, 'Next').click();
  await button(page, 'Done').click();

  await button(page, 'Add update').click();
  await radio(page, 'Rejected').click();
  await field(page, 'Note (optional)').fill('physical damage');
  await button(page, 'Save', true).click();
  await expect(text(page, /^Samsung refused this claim on /)).toBeVisible();
  await expect(text(page, 'Reason: physical damage')).toBeVisible();
  const refused = page.url();

  await button(page, 'Draft a complaint').click();
  await expect(field(page, 'What went wrong')).toHaveValue('It stopped cooling');
  await radio(page, 'Replacement').click();
  await button(page, 'Write the letter').click();
  const letter = field(page, 'Letter');
  await expect(letter).toHaveValue(/asking for a replacement under the warranty/);
  await letter.fill(`${await letter.inputValue()}\nPlease call after 6 pm.`);
  await button(page, 'Send', true).click();
  await button(page, 'WhatsApp').click();
  await expect(text(page, 'Noted on the claim.')).toBeVisible();
  await forceSync(page);
  await expectSql(
    `select string_agg(status || ':' || coalesce(channel, '-'), ' ' order by created_at)
     from public.claim_events where vault_id = ${lit(vaultId(email))}`,
    'open:- rejected:- rejected:whatsapp',
  );

  // The same in Hindi, with a Hindi letter
  await page.goto('/settings');
  await button(page, /^Language/).click();
  await radio(page, 'हिंदी').click();
  // The account's name, under the letter, comes from its made-up address
  const mine = [
    email.split('@')[0]!,
    'Samsung',
    'Fridge',
    'physical damage',
    'It stopped cooling',
    'e-jagriti.gov.in',
    'Asha Verma', // typed at sign-up
  ];
  await page.goto(refused);
  await expect(text(page, 'अब आप क्या कर सकते हैं')).toBeVisible();
  await expectHindiOnly(page, mine, 'refused');
  await button(page, 'शिकायत की चिट्ठी बनाएँ').click();
  await expectHindiOnly(page, [...mine, 'English'], 'complaint details');
  await button(page, 'चिट्ठी लिखें').click();
  await expect(field(page, 'चिट्ठी')).toHaveValue(/महोदय\/महोदया/);
  await expectHindiOnly(page, mine, 'letter');
});
