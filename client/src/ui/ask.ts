// 대화 창: 모든 화면에 떠 있는 버튼으로 연다. 내 할 일 기록에 대해 묻고, AI 가 제안한 할 일을 확인해서 추가한다.
// 대화는 메모리에만 있어 새로고침하면 사라진다.
import { MAX_QUESTION, parseAnswer, type NewTask } from '../../../shared/ask.ts';
import { describeRecurrence } from '../../../shared/recurrence.ts';
import { REMINDER_LABELS } from '../../../shared/reminders.ts';
import { INBOX_ID, toMinutes } from '../../../shared/task.ts';
import type { App } from '../app.ts';
import { askQuestion } from '../ask.ts';
import { formatRange, formatShort, formatTime } from '../format.ts';
import { listProjects } from '../store/projects.ts';
import { h, replaceChildren } from './dom.ts';
import { describeErrors, PRIORITY_LABELS } from './task-editor.ts';

const SVG = 'http://www.w3.org/2000/svg';

function chatIcon(): SVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: '26', height: '26', fill: 'currentColor', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', 'M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-5 4v-4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z');
  svg.appendChild(path);
  return svg;
}

function whenText(t: NewTask): string {
  if (t.dueDate === null) return '날짜 없음';
  const date = t.endDate ? `${formatShort(t.dueDate)} ~ ${formatShort(t.endDate)}` : formatShort(t.dueDate);
  if (t.dueTime === null) return date;
  const start = toMinutes(t.dueTime);
  return `${date} ${t.durationMin === null ? formatTime(t.dueTime) : formatRange(start, start + t.durationMin)}`;
}

/** 제안 카드. "추가"를 눌러야 등록된다 */
async function proposalCard(app: App, t: NewTask): Promise<HTMLElement> {
  const name = t.project?.trim().toLowerCase();
  const project = name ? (await listProjects(app.ctx.db)).find((p) => !p.deleted && p.name.toLowerCase() === name) : undefined;
  const details = [
    t.location,
    project?.name ?? '수신함',
    t.recurrence ? describeRecurrence(t.recurrence) : null,
    t.priority < 4 ? `우선순위 ${PRIORITY_LABELS[t.priority]}` : null,
    t.reminders.length > 0 ? `알림 ${t.reminders.map((r) => REMINDER_LABELS[r]).join(', ')}` : null,
    ...t.tags.map((x) => `#${x}`),
  ];
  const error = h('p', { class: 'error', role: 'alert', hidden: true });
  const action = h('div', {});
  const add = h('button', { type: 'button', class: 'btn btn-small btn-primary' }, '추가');
  add.addEventListener('click', () => {
    add.disabled = true; // 두 번 눌러도 하나만 만든다
    void (async () => {
      const r = await app.tasks.addTask({ ...t, projectId: project?.id ?? INBOX_ID });
      if (!r.ok) throw new Error(describeErrors(r.errors));
      const id = r.task.id;
      const open = h('button', { type: 'button', class: 'btn btn-small', onclick: () => app.navigate(`#/task/${encodeURIComponent(id)}`) }, '열기');
      replaceChildren(action, h('span', { role: 'status' }, '추가했어요 '), open);
      open.focus();
      await app.refresh();
    })().catch((err: unknown) => {
      console.error(err);
      error.textContent = `추가하지 못했어요. ${err instanceof Error ? err.message : ''}`;
      error.hidden = false;
      add.disabled = false;
    });
  });
  action.appendChild(add);
  return h(
    'div',
    { class: 'ask-card', role: 'group', 'aria-label': t.title },
    h('p', { class: 'ask-card-title' }, t.title),
    h('p', {}, whenText(t)),
    h('p', { class: 'hint' }, details.filter(Boolean).join(' · ')),
    error,
    action,
  );
}

export function createAskPanel(app: App): HTMLElement {
  const turns: { q: string; a: string }[] = [];
  let pending = false;

  const fab = h('button', { type: 'button', class: 'ask-fab', 'aria-label': '대화 열기', onclick: () => setOpen(true) });
  fab.appendChild(chatIcon());
  const log = h('div', { class: 'ask-log', role: 'log', tabindex: '0', 'aria-label': '대화 내용' });
  log.appendChild(h('p', { class: 'hint' }, '기록을 묻거나 할 일을 추가해 달라고 해 보세요. 예: "마지막 미용실 방문이 언제야?", "내일 3시 치과 추가해줘"'));
  log.appendChild(h('p', { class: 'hint' }, '질문과 찾은 할 일은 Google로 전송돼요.'));
  const input = h('input', { type: 'text', id: 'ask-input', maxlength: MAX_QUESTION, autocomplete: 'off', placeholder: '질문하거나 할 일 추가' });
  const send = h('button', { type: 'submit', class: 'btn btn-primary' }, '보내기');
  const form = h('form', { class: 'quick-add' }, h('label', { class: 'sr-only', for: 'ask-input' }, '질문'), input, send);
  const panel = h(
    'section',
    { class: 'ask-panel', 'aria-label': '대화' },
    h('div', { class: 'ask-head' }, h('h2', {}, '대화'), h('button', { type: 'button', class: 'btn btn-small btn-ghost', 'aria-label': '대화 닫기', onclick: () => setOpen(false) }, '닫기')),
    log,
    form,
  );
  const backdrop = h('div', { class: 'ask-backdrop', onclick: () => setOpen(false) });

  function setUnread(unread: boolean): void {
    fab.classList.toggle('unread', unread);
    fab.setAttribute('aria-label', unread ? '대화 열기, 새 답이 있어요' : '대화 열기');
  }
  function setOpen(open: boolean): void {
    panel.hidden = backdrop.hidden = !open;
    fab.hidden = open;
    if (open) setUnread(false);
    (open ? input : fab).focus();
    log.scrollTop = log.scrollHeight;
  }

  async function ask(question: string): Promise<void> {
    pending = send.disabled = true;
    const item = h('div', {}, h('p', { class: 'ask-q' }, question));
    const reply = h('div', {}, h('p', { class: 'hint' }, '답을 찾는 중이에요…'));
    item.appendChild(reply);
    log.appendChild(item);
    log.scrollTop = log.scrollHeight;

    const r = await askQuestion(question, turns);
    if (r.ok) {
      turns.push({ q: question, a: r.answer });
      const { text, adds, broken } = parseAnswer(r.answer);
      const cards = await Promise.all(adds.map((t) => proposalCard(app, t)));
      replaceChildren(
        reply,
        text !== '' && h('p', { class: 'ask-a' }, text),
        ...cards,
        broken > 0 && h('p', { class: 'error' }, `제안 ${broken}개는 내용이 올바르지 않아 뺐어요. 다시 말해 주세요.`),
      );
    } else {
      const retry = () => {
        if (pending) return;
        item.remove();
        input.focus();
        void ask(question);
      };
      replaceChildren(reply, h('p', { class: 'error' }, r.message), h('button', { type: 'button', class: 'btn btn-small', onclick: retry }, '다시 시도'));
    }
    pending = send.disabled = false;
    if (panel.hidden) setUnread(true);
    item.scrollIntoView({ block: 'nearest' });
  }

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const question = input.value.trim();
    if (question === '' || pending) return;
    input.value = '';
    void ask(question);
  });
  panel.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && !ev.isComposing) setOpen(false);
  });

  panel.hidden = backdrop.hidden = true;
  return h('div', {}, fab, backdrop, panel);
}
