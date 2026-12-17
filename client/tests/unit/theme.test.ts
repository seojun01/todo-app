import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_COORDS } from '../../src/solar.ts';
import { getThemeCoords, getThemeMode, resolveTheme, setThemeCoords, setThemeMode } from '../../src/theme.ts';

function withMockStorage(fn: () => void): void {
  const store = new Map<string, string>();
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  });
  try {
    fn();
  } finally {
    if (prev) Object.defineProperty(globalThis, 'localStorage', prev);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
}

test('resolveTheme: sun·light·dark·system 네 가지 모드를 정확히 해석한다', () => {
  const day = new Date('2026-12-17T12:00:00+09:00');
  const night = new Date('2026-12-17T21:00:00+09:00');

  assert.equal(resolveTheme('sun', day, DEFAULT_COORDS, true), 'light');
  assert.equal(resolveTheme('sun', night, DEFAULT_COORDS, false), 'dark');
  assert.equal(resolveTheme('light', night, DEFAULT_COORDS, true), 'light');
  assert.equal(resolveTheme('dark', day, DEFAULT_COORDS, false), 'dark');
  assert.equal(resolveTheme('system', day, DEFAULT_COORDS, true), 'dark');
  assert.equal(resolveTheme('system', night, DEFAULT_COORDS, false), 'light');
});

test('테마 모드와 위치 좌표를 localStorage 에 저장·초기화한다', () => {
  withMockStorage(() => {
    assert.equal(getThemeMode(), 'sun');
    assert.deepEqual(getThemeCoords(), { coords: DEFAULT_COORDS, custom: false });

    setThemeMode('dark');
    assert.equal(getThemeMode(), 'dark');

    setThemeCoords({ lat: 35.1796, lon: 129.0756 });
    const saved = getThemeCoords();
    assert.equal(saved.custom, true);
    assert.deepEqual(saved.coords, { lat: 35.1796, lon: 129.0756 });

    setThemeCoords(null);
    assert.deepEqual(getThemeCoords(), { coords: DEFAULT_COORDS, custom: false });
  });
});
