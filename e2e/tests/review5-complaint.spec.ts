// Phase 5 review: the complaint letter's choices (complaint.spec.ts takes the plain path), and a claim
// that was never refused.
import {
  addItem,
  button,
  expect,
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

test('the letter follows the choices, needs a problem, and is only for a refused claim', async ({
  newApp,
  account,
}) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  await addItem(page, { name: 'Voltas Cooler', years: 2 });
  await button(page, 'Claim warranty').click();
  await field(page, 'Describe in a few words').fill('Fan does not spin');
  await button(page, 'Next').click();
  await button(page, 'Next').click();
  await button(page, 'Done').click();

  // Not refused (yet): no letter for it
  await expect(page).toHaveURL(/\/claims\/[0-9a-f-]{36}$/);
  const claim = new URL(page.url()).pathname;
  await page.goto(`${claim}/complaint`);
  await expect(text(page, "This claim isn't marked as refused.")).toBeVisible();
  await expect(button(page, 'Write the letter')).toHaveCount(0);
  await page.goto(claim);
  await button(page, 'Add update').click();
  await radio(page, 'Rejected').click();
  await button(page, 'Save', true).click();
  await button(page, 'Draft a complaint').click();
  await expect(page).toHaveURL(/\/complaint$/);

  // Nothing to complain about: no letter
  await field(page, 'What went wrong').fill('  ');
  await button(page, 'Write the letter').click();
  await expect(text(page, 'Say in a few words what went wrong')).toBeVisible();
  await expect(text(page, 'Step 1 of 2')).toBeVisible();

  // A polite request for a refund, without name and phone
  await field(page, 'What went wrong').fill('The motor burnt out <b>twice</b> & smoked');
  await radio(page, 'Refund').click();
  await radio(page, 'Polite').click();
  await field(page, 'Phone number (optional)').fill('9812345678');
  await page.getByRole('switch', { name: 'Include my name and phone number' }).click();
  await button(page, 'Write the letter').click();
  const letter = field(page, 'Letter');
  await expect(letter).toHaveValue(/I am asking for a refund\./);
  await expect(letter).toHaveValue(/I look forward to your reply\./);
  await expect(letter).toHaveValue(/The motor burnt out <b>twice<\/b> & smoked\./);
  await expect(letter).toHaveValue(/Yours sincerely,$/);
  await expect(letter).not.toHaveValue(/9812345678|within 15 days/);

  // Written again with other choices
  await button(page, 'Write again').click();
  await radio(page, 'Firm').click();
  await page.getByRole('switch', { name: 'Include my name and phone number' }).click();
  await field(page, 'Your name').fill('Asha Rao');
  await button(page, 'Write the letter').click();
  await expect(letter).toHaveValue(/within 15 days/);
  await expect(letter).toHaveValue(/Yours sincerely,\nAsha Rao\n9812345678$/);

  // Nothing was sent, so the claim has nothing new
  await forceSync(page);
  const events = `select string_agg(status || ':' || coalesce(channel, '-'), ' ' order by created_at)
     from public.claim_events where vault_id = ${lit(vaultId(email))}`;
  await expectSql(events, 'open:- rejected:-');
});
