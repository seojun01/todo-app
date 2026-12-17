// 화면 테마 관리: 일출·일몰 자동 전환(기본) / 라이트 / 다크 / 기기 설정
import { DEFAULT_COORDS, isDaylight, nextSunTransition, type Coords } from './solar.ts';

export type ThemeMode = 'sun' | 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

const MODE_KEY = 'todo.theme-mode';
const COORDS_KEY = 'todo.theme-coords';
const THEME_META_COLOR: Record<ResolvedTheme, string> = {
  light: '#f4f6f9',
  dark: '#151c27',
};
const MAX_TIMEOUT = 2_147_483_647;

function storage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export function getThemeMode(): ThemeMode {
  const v = storage()?.getItem(MODE_KEY);
  return v === 'sun' || v === 'light' || v === 'dark' || v === 'system' ? v : 'sun';
}

export function setThemeMode(mode: ThemeMode): void {
  try {
    storage()?.setItem(MODE_KEY, mode);
  } catch {
    /* 저장소를 쓸 수 없으면 이번 실행에서만 유지한다 */
  }
}

export function getThemeCoords(): { coords: Coords; custom: boolean } {
  try {
    const raw = storage()?.getItem(COORDS_KEY);
    if (!raw) return { coords: DEFAULT_COORDS, custom: false };
    const parsed = JSON.parse(raw) as Partial<Coords>;
    if (
      typeof parsed.lat === 'number' &&
      typeof parsed.lon === 'number' &&
      Number.isFinite(parsed.lat) &&
      Number.isFinite(parsed.lon) &&
      parsed.lat >= -90 &&
      parsed.lat <= 90 &&
      parsed.lon >= -180 &&
      parsed.lon <= 180
    ) {
      return { coords: { lat: parsed.lat, lon: parsed.lon }, custom: true };
    }
  } catch {
    /* 잘못된 값은 기본 좌표로 돌린다 */
  }
  return { coords: DEFAULT_COORDS, custom: false };
}

export function setThemeCoords(coords: Coords | null): void {
  try {
    if (coords === null) storage()?.removeItem(COORDS_KEY);
    else storage()?.setItem(COORDS_KEY, JSON.stringify({ lat: Number(coords.lat.toFixed(4)), lon: Number(coords.lon.toFixed(4)) }));
  } catch {
    /* 저장소를 쓸 수 없으면 건너뛴다 */
  }
}

export function resolveTheme(mode: ThemeMode, now: Date, coords: Coords, prefersDark: boolean): ResolvedTheme {
  if (mode === 'light' || mode === 'dark') return mode;
  if (mode === 'system') return prefersDark ? 'dark' : 'light';
  return isDaylight(now, coords) ? 'light' : 'dark';
}

function systemPrefersDark(): boolean {
  try {
    return globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  } catch {
    return false;
  }
}

export function applyTheme(now: Date = new Date()): ResolvedTheme {
  const mode = getThemeMode();
  const { coords } = getThemeCoords();
  const resolved = resolveTheme(mode, now, coords, systemPrefersDark());
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = resolved;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (meta) meta.content = THEME_META_COLOR[resolved];
  }
  return resolved;
}

let timer: ReturnType<typeof setTimeout> | null = null;
let currentNow: () => Date = () => new Date();
let started = false;

/** 현재 시각·모드에 맞춰 테마를 즉시 반영하고 다음 일출/일몰 전환 타이머를 맞춘다 */
export function refreshTheme(): ResolvedTheme {
  const now = currentNow();
  const resolved = applyTheme(now);
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
  if (getThemeMode() === 'sun') {
    const { coords } = getThemeCoords();
    const next = nextSunTransition(now, coords);
    const delay = Math.min(MAX_TIMEOUT, Math.max(1000, next.getTime() - now.getTime() + 500));
    timer = setTimeout(() => {
      refreshTheme();
    }, delay);
  }
  return resolved;
}

/** 앱 시작 시 테마 자동 전환(일출·일몰 타이머, 시스템 테마 감지, 화면 복귀)을 켠다 */
export function startThemeAutoUpdate(nowFn: () => Date = () => new Date()): void {
  currentNow = nowFn;
  refreshTheme();
  if (started) return;
  started = true;

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') refreshTheme();
    });
  }
  try {
    const mq = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
    mq?.addEventListener?.('change', () => {
      if (getThemeMode() === 'system') refreshTheme();
    });
  } catch {
    /* matchMedia 를 지원하지 않는 환경 */
  }
}
