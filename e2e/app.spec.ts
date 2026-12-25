import { devices, expect, test, type Page } from '@playwright/test';

import type axeCore from 'axe-core';

/** Fails on content wider than the page, or a serious accessibility problem in either theme. */
async function expectSoundPage(page: Page) {
  const overflow = await page.locator('main').evaluate(main => main.scrollWidth - main.clientWidth);
  expect(overflow, `${page.url()} overflows sideways`).toBeLessThanOrEqual(0);
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
  for (const theme of ['first theme', 'second theme']) {
    const problems = await page.evaluate(async () => {
      const { axe } = window as unknown as { axe: typeof axeCore };
      const { violations } = await axe.run();
      return violations
        .filter(v => v.impact === 'serious' || v.impact === 'critical')
        .flatMap(v => v.nodes.map(n => `${v.id}: ${n.target.join(' ')} ${n.failureSummary}`));
    });
    expect(problems, `${page.url()} in the ${theme}`).toEqual([]);
    await page.getByRole('button', { name: /Switch to/ }).click();
    await page.waitForTimeout(400); // colour transitions
  }
}

test('a mess is set up, a student answers, and the kitchen sees it', async ({ browser }) => {
  const staff = await (await browser.newContext()).newPage();
  await staff.goto('/');
  await expect(staff).toHaveTitle('Smart Mess');

  await staff.getByLabel('Setup code').fill('E2ESETUP');
  await staff.getByLabel('Mess name').fill('Test Hostel');
  await staff.getByLabel('Your name').fill('Test Staff');
  await staff.getByLabel('Email').fill('staff@example.test');
  await staff.getByLabel('Password').fill('e2e-staff-pass');
  await staff.getByRole('button', { name: 'Set up mess' }).click();
  await expect(staff.getByRole('heading', { name: 'Kitchen' })).toBeVisible();

  await staff.getByRole('link', { name: 'Weekly menu' }).click();
  await staff.getByRole('button', { name: 'Fill in a sample week' }).click();
  await staff.getByRole('button', { name: 'Save menu' }).click();
  await expect(staff.getByText('Menu saved')).toBeVisible();
  await expectSoundPage(staff);

  await staff.getByRole('link', { name: 'Settings' }).click();
  const code = await staff.locator('.font-mono').innerText();
  await expectSoundPage(staff);

  const { defaultBrowserType: _, ...phone } = devices['Pixel 5'];
  const student = await (await browser.newContext(phone)).newPage();
  await student.goto('/register');
  await student.getByLabel('Join code').fill(code.toLowerCase());
  await student.getByLabel('Name', { exact: true }).fill('Asha Rao');
  await student.getByLabel('Room').fill('A-101');
  await student.getByLabel('Email').fill('asha@example.test');
  await student.getByLabel('Password').fill('e2e-student-pass');
  await student.getByRole('button', { name: 'Create account' }).click();
  await expect(student.getByRole('heading', { name: 'Hello, Asha' })).toBeVisible();

  // Tomorrow’s dinner is always open for answers, whatever time the test runs.
  const day = student.locator('section').filter({ hasText: 'Tomorrow' }).last();
  const dinner = day.getByRole('group', { name: 'Dinner answer' });
  const saved = student.waitForResponse(r => r.url().endsWith('/response') && r.ok());
  await dinner.getByRole('button', { name: 'Skipping' }).click();
  await saved;
  await student.reload();
  await expect(dinner.getByRole('button', { name: 'Skipping' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expectSoundPage(student);

  await staff.getByRole('link', { name: 'Kitchen' }).click();
  await staff.getByRole('button', { name: 'Tomorrow, dinner' }).click();
  await expect(staff.locator('dl > div').filter({ hasText: 'Skipping' })).toContainText('1');
  await expectSoundPage(staff);

  // Staff pages are closed to students.
  await student.goto('/admin/people');
  await expect(student).toHaveURL(/\/student$/);

  await staff.getByRole('button', { name: 'Log out' }).click();
  await expect(staff.getByRole('heading', { name: 'Log in' })).toBeVisible();
});
