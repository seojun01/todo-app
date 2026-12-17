// 대화 화면: 내 할 일 기록에 대해 묻고 답을 받는다. 대화는 메모리에만 있어 새로고침하면 사라진다.
import { MAX_QUESTION } from '../../../shared/ask.ts';
import type { App, ViewRenderer } from '../app.ts';
import { askQuestion } from '../ask.ts';
import { h } from './dom.ts';

interface Entry {
  q: string;
  /** 답도 오류도 없으면 기다리는 중 */
  a?: string;
  error?: string;
}

let entries: Entry[] = [];

async function ask(app: App, question: string): Promise<void> {
  const turns = entries.flatMap((e) => (e.a === undefined ? [] : [{ q: e.q, a: e.a }]));
  const entry: Entry = { q: question };
  entries.push(entry);
  void app.refresh();
  const r = await askQuestion(question, turns);
  if (r.ok) entry.a = r.answer;
  else entry.error = r.message;
  await app.refresh();
}

export const renderAsk: ViewRenderer = (app, root) => {
  const pending = entries.some((e) => e.a === undefined && e.error === undefined);
  const input = h('input', { type: 'text', id: 'ask-input', maxlength: MAX_QUESTION, autocomplete: 'off', placeholder: '마지막 미용실 방문이 언제야?', 'data-keep': 'ask', 'data-key': 'ask' });
  const submit = (ev: Event) => {
    ev.preventDefault();
    const question = input.value.trim();
    if (question === '' || pending) return;
    input.value = ''; // 다시 그리면서 되살아나지 않게 먼저 비운다
    void ask(app, question);
  };
  const retry = (entry: Entry) => {
    entries = entries.filter((e) => e !== entry);
    void ask(app, entry.q);
  };

  root.appendChild(h('div', { class: 'view-header' }, h('h2', {}, '대화')));
  root.appendChild(
    h(
      'form',
      { class: 'quick-add', onsubmit: submit },
      h('label', { class: 'sr-only', for: 'ask-input' }, '질문'),
      input,
      h('button', { type: 'submit', class: 'btn btn-primary', disabled: pending }, '물어보기'),
    ),
  );
  root.appendChild(h('p', { class: 'hint' }, '내 할 일 기록에서 찾아 답해요. 질문과 찾은 할 일은 Google로 전송돼요.'));
  // 최근 질문이 위로 온다
  root.appendChild(
    h(
      'ul',
      { class: 'ask-list', 'aria-live': 'polite' },
      ...[...entries].reverse().map((e) =>
        h(
          'li',
          {},
          h('p', { class: 'ask-q' }, e.q),
          e.a !== undefined ? h('p', { class: 'ask-a' }, e.a) : null,
          e.error !== undefined ? h('p', { class: 'error' }, e.error) : null,
          e.error !== undefined ? h('button', { type: 'button', class: 'btn btn-small', disabled: pending, onclick: () => retry(e) }, '다시 시도') : null,
          e.a === undefined && e.error === undefined ? h('p', { class: 'hint' }, '답을 찾는 중이에요…') : null,
        ),
      ),
    ),
  );
};
