import { expect, test, type Page } from '@playwright/test';
import { navTo, openApp, row } from './helpers.ts';

test.use({ timezoneId: 'Asia/Seoul', locale: 'ko-KR', serviceWorkers: 'block' });

const fab = (page: Page) => page.getByRole('button', { name: /^대화 열기/ });
const panel = (page: Page) => page.getByRole('region', { name: '대화' });

test('대화: 모든 화면의 버튼으로 열고, 닫거나 화면을 옮겨도 답을 기다리고, 실패하면 다시 시도한다', async ({ page }) => {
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
  await openApp(page);
  await expect(panel(page)).toBeHidden();
  await fab(page).click();
  const input = page.getByLabel('질문');
  await expect(input).toBeFocused();
  await input.fill('마지막 미용실 방문이 언제야?');
  await input.press('Enter');
  await expect(page.getByText('답을 찾는 중이에요…')).toBeVisible();
  await expect(input).toHaveValue('');
  await navTo(page, '캘린더'); // 넓은 화면에서는 열어 둔 채 다른 화면을 쓸 수 있다
  await expect(page.getByText('답을 찾는 중이에요…')).toBeVisible();
  await expect(page.getByRole('button', { name: '보내기' })).toBeDisabled();
  await input.press('Escape');
  await expect(panel(page)).toBeHidden();
  await expect(fab(page)).toBeFocused();
  release();
  await page.getByRole('button', { name: '대화 열기, 새 답이 있어요' }).click();
  await expect(page.getByText('답이 너무 오래 걸려요')).toBeVisible();
  await page.getByRole('button', { name: '다시 시도' }).click();
  await expect(page.getByText('근거: 미용실 <b>예약</b>')).toBeVisible();
  await expect(page.getByText('마지막 미용실 방문이 언제야?', { exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: '대화 닫기' }).click();
  await expect(page.getByRole('button', { name: '대화 열기', exact: true })).toBeVisible(); // 본 답은 새 답이 아니다
});

test('대화: 제안 카드에서 추가를 눌러야 등록되고, 한 번만 등록된다', async ({ page }) => {
  const asked: { history: unknown[] }[] = [];
  await page.route('**/api/ask', async (route) => {
    asked.push(route.request().postDataJSON());
    return route.fulfill({
      json: {
        answer:
          '아래 내용으로 추가할까요?\n@@ADD {"title":"치과 예약","date":"2026-11-12","time":"15:00","end":"16:00","location":"춘천"}\n@@ADD {"title":"약 사기","date":"2026-11-12"}\n@@ADD {"title":"","date":"x"}',
      },
    });
  });
  await openApp(page);
  await fab(page).click();
  await page.getByLabel('질문').fill('오늘 3시 치과, 약 사기 추가해줘');
  await page.getByLabel('질문').press('Enter');
  const card = panel(page).getByRole('group', { name: '치과 예약' });
  await expect(card).toContainText('11월 12일 (목)');
  await expect(card).toContainText('오후 3:00 ~ 오후 4:00');
  await expect(card).toContainText('춘천');
  await expect(card).toContainText('수신함');
  await expect(panel(page)).not.toContainText('@@ADD');
  await expect(panel(page).getByText('제안 1개는 내용이 올바르지 않아 뺐어요')).toBeVisible();
  await expect(row(page, '치과 예약').and(page.locator('li.task'))).toHaveCount(0);

  await card.getByRole('button', { name: '추가', exact: true }).dblclick();
  await expect(card.getByText('추가했어요')).toBeVisible();
  await expect(page.locator('li.task').filter({ hasText: '치과 예약' })).toHaveCount(1);
  await panel(page).getByRole('group', { name: '약 사기' }).getByRole('button', { name: '추가', exact: true }).click();
  await expect(page.locator('li.task').filter({ hasText: '약 사기' })).toHaveCount(1);
  await card.getByRole('button', { name: '열기' }).click();
  await expect(page).toHaveURL(/#\/task\//);

  await page.getByLabel('질문').fill('4시로 바꿔줘'); // 이어 묻기에는 앞의 제안도 함께 간다
  await page.getByLabel('질문').press('Enter');
  await expect.poll(() => asked.length).toBe(2);
  expect(JSON.stringify(asked[1]!.history)).toContain('@@ADD');
});

test('대화: 폰에서는 아래에서 올라오고, 바깥을 누르면 닫히고, 하단 메뉴를 가리지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await openApp(page);
  const nav = (await page.getByRole('navigation', { name: '주 메뉴' }).boundingBox())!;
  const b = (await fab(page).boundingBox())!;
  expect(b.y + b.height).toBeLessThanOrEqual(nav.y);
  await fab(page).click();
  const p = (await panel(page).boundingBox())!;
  expect([p.x, p.width, Math.round(p.y + p.height)]).toEqual([0, 390, 700]);
  await page.mouse.click(195, 40);
  await expect(panel(page)).toBeHidden();
});
