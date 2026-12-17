import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { navTo, openApp, quickAdd } from './helpers.ts';

test.use({ timezoneId: 'Asia/Seoul', locale: 'ko-KR' });

async function expectNoViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
}

test('일출 이후(09:00)에는 라이트모드, 일몰 이후(20:00)에는 다크모드로 자동 전환되고 접근성 위반이 없다', async ({ page }) => {
  await openApp(page, '2026-11-12T09:00:00+09:00');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await quickAdd(page, '낮 할 일');
  await expectNoViolations(page);

  await openApp(page, '2026-11-12T20:00:00+09:00');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await quickAdd(page, '밤 할 일');
  await expectNoViolations(page);

  await navTo(page, '설정');
  await expect(page.getByRole('heading', { level: 3, name: '화면 테마' })).toBeVisible();
  await expectNoViolations(page);
});

test('설정 화면에서 라이트·다크·일출일몰 자동 전환이 저장된다', async ({ page }) => {
  await openApp(page, '2026-11-12T09:00:00+09:00', '#/settings');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await page.getByRole('radio', { name: '다크' }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.getByRole('radio', { name: '일출·일몰 자동' }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});
