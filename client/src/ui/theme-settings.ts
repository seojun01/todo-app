// 설정 화면의 "화면 테마" 영역: 일출·일몰 자동 전환 / 라이트 / 다크 / 기기 설정
import type { App } from '../app.ts';
import { formatTime } from '../format.ts';
import { sunTimes } from '../solar.ts';
import { getThemeCoords, getThemeMode, refreshTheme, setThemeCoords, setThemeMode, type ThemeMode } from '../theme.ts';
import { h } from './dom.ts';

const MODES: { value: ThemeMode; label: string }[] = [
  { value: 'sun', label: '일출·일몰 자동' },
  { value: 'light', label: '라이트' },
  { value: 'dark', label: '다크' },
  { value: 'system', label: '기기 설정' },
];

function formatDateTime(d: Date): string {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return formatTime(`${hh}:${mm}`);
}

export function renderThemeSection(app: App): HTMLElement {
  const mode = getThemeMode();
  const { coords, custom } = getThemeCoords();
  const resolved = refreshTheme();
  const now = app.ctx.now();
  const { sunrise, sunset } = sunTimes(now, coords);

  const modeLabel = resolved === 'light' ? '라이트 모드' : '다크 모드';
  let statusText = `지금은 ${modeLabel}예요.`;
  if (mode === 'sun') {
    const sunInfo = sunrise && sunset ? `오늘 일출 ${formatDateTime(sunrise)} · 일몰 ${formatDateTime(sunset)}` : '기본 낮·밤 시간(6시~18시)';
    statusText = `지금은 ${modeLabel}예요 · ${sunInfo} · 기준: ${custom ? '내 위치' : '서울 (기본)'}`;
  } else if (mode === 'system') {
    statusText = `기기의 화면 설정을 따르고 있어요 (${modeLabel}).`;
  }

  const hint = h('p', { class: 'hint', role: 'status' }, statusText);
  const error = h('p', { class: 'error', role: 'alert', hidden: true });

  const radios = MODES.map((m) => {
    const input = h('input', {
      type: 'radio',
      name: 'theme-mode',
      value: m.value,
      checked: mode === m.value,
      onchange: () => {
        setThemeMode(m.value);
        refreshTheme();
        void app.refresh();
      },
    }) as HTMLInputElement;
    return h('label', {}, input, ` ${m.label}`);
  });

  const section = h(
    'section',
    { class: 'section', 'aria-labelledby': 'theme-heading' },
    h('div', { class: 'section-head' }, h('h3', { id: 'theme-heading' }, '화면 테마')),
    h('fieldset', { class: 'field' }, h('legend', {}, '전환 방식'), h('div', { class: 'radio-row' }, ...radios)),
    hint,
    error,
  );

  if (mode === 'sun') {
    const row = h('div', { class: 'theme-actions' });
    const geoBtn = h('button', { type: 'button', class: 'btn btn-small' }, '현재 위치로 맞추기') as HTMLButtonElement;
    geoBtn.addEventListener('click', () => {
      error.hidden = true;
      if (!navigator.geolocation) {
        error.textContent = '이 브라우저는 위치 확인을 지원하지 않아요.';
        error.hidden = false;
        return;
      }
      geoBtn.disabled = true;
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setThemeCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude });
          refreshTheme();
          app.toasts.show('이 기기의 위치로 일출·일몰 시각을 맞췄어요', { duration: 4000 });
          void app.refresh();
        },
        () => {
          geoBtn.disabled = false;
          error.textContent = '위치 권한이 허용되지 않았어요. 기본 위치(서울)를 그대로 써요.';
          error.hidden = false;
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 3_600_000 },
      );
    });
    row.appendChild(geoBtn);

    if (custom) {
      const resetBtn = h(
        'button',
        {
          type: 'button',
          class: 'btn btn-small btn-ghost',
          onclick: () => {
            setThemeCoords(null);
            refreshTheme();
            app.toasts.show('기본 위치(서울)로 되돌렸어요', { duration: 3000 });
            void app.refresh();
          },
        },
        '서울(기본)으로 되돌리기',
      );
      row.appendChild(resetBtn);
    }
    section.appendChild(row);
  }

  return section;
}
