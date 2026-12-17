import { expect, test } from '@playwright/test';
import { navTo } from './helpers.ts';

test.use({ serviceWorkers: 'block' });

test('대화: 질문하고, 기다리는 동안 다시 그려도 유지되고, 실패하면 다시 시도한다', async ({ page }) => {
  let calls = 0;
  let release = () => {};
  const gate = new Promise<void>((r) => (release = r));
  await page.route('**/api/ask', async (route) => {
    calls++;
    if (calls === 1) {
      await gate;
      return route.fulfill({ status: 504, json: { error: 'timeout', message: '답이 너무 오래 걸려요' } });
    }
    return route.fulfill({ json: { answer: '3월 5일이에요\n근거: 미용실 <b>예약</b>' } });
  });
  await page.goto('/');
  await navTo(page, '대화');
  const input = page.getByLabel('질문');
  await input.fill('마지막 미용실 방문이 언제야?');
  await input.press('Enter');
  await expect(page.getByText('답을 찾는 중이에요…')).toBeVisible();
  await expect(input).toHaveValue('');
  await navTo(page, '오늘');
  await navTo(page, '대화');
  await expect(page.getByText('답을 찾는 중이에요…')).toBeVisible();
  await expect(page.getByRole('button', { name: '물어보기' })).toBeDisabled();
  release();
  await expect(page.getByText('답이 너무 오래 걸려요')).toBeVisible();
  await page.getByRole('button', { name: '다시 시도' }).click();
  await expect(page.getByText('근거: 미용실 <b>예약</b>')).toBeVisible();
  await expect(page.getByText('마지막 미용실 방문이 언제야?')).toHaveCount(1);
});
