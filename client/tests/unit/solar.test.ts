import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_COORDS, isDaylight, nextSunTransition, sunTimes } from '../../src/solar.ts';

test('일출·일몰: 서울 겨울(12/17)과 여름(6/21) 시각이 합리적인 범위다', () => {
  const winter = sunTimes(new Date('2026-12-17T12:00:00+09:00'), DEFAULT_COORDS);
  assert.ok(winter.sunrise && winter.sunset);
  assert.ok(winter.sunrise.getTime() < winter.sunset.getTime());
  // 서울 12월 중순: 일출 07시경, 일몰 17시경 (UTC+9 기준으로 계산)
  const wRiseH = (winter.sunrise.getUTCHours() + 9) % 24;
  const wSetH = (winter.sunset.getUTCHours() + 9) % 24;
  assert.equal(wRiseH, 7);
  assert.equal(wSetH, 17);

  const summer = sunTimes(new Date('2026-06-21T12:00:00+09:00'), DEFAULT_COORDS);
  assert.ok(summer.sunrise && summer.sunset);
  const sRiseH = (summer.sunrise.getUTCHours() + 9) % 24;
  const sSetH = (summer.sunset.getUTCHours() + 9) % 24;
  assert.equal(sRiseH, 5);
  assert.equal(sSetH, 19);
});

test('isDaylight: 새벽·밤은 false, 낮은 true 다', () => {
  assert.equal(isDaylight(new Date('2026-12-17T06:30:00+09:00'), DEFAULT_COORDS), false);
  assert.equal(isDaylight(new Date('2026-12-17T12:00:00+09:00'), DEFAULT_COORDS), true);
  assert.equal(isDaylight(new Date('2026-12-17T18:30:00+09:00'), DEFAULT_COORDS), false);
});

test('nextSunTransition: 일출 전이면 오늘 일출, 낮이면 오늘 일몰, 일몰 후면 내일 일출을 준다', () => {
  const beforeRise = new Date('2026-12-17T05:00:00+09:00');
  const t1 = nextSunTransition(beforeRise, DEFAULT_COORDS);
  assert.equal((t1.getUTCHours() + 9) % 24, 7);

  const noon = new Date('2026-12-17T12:00:00+09:00');
  const t2 = nextSunTransition(noon, DEFAULT_COORDS);
  assert.equal((t2.getUTCHours() + 9) % 24, 17);

  const night = new Date('2026-12-17T21:00:00+09:00');
  const t3 = nextSunTransition(night, DEFAULT_COORDS);
  assert.ok(t3.getTime() > night.getTime());
  assert.equal((t3.getUTCHours() + 9) % 24, 7);
});

test('극지방 백야·극야에서는 null 을 반환하고 6~18시 폴백으로 동작한다', () => {
  const arcticSummer = { lat: 78.2, lon: 15.6 };
  const s = sunTimes(new Date('2026-06-21T12:00:00Z'), arcticSummer);
  assert.equal(s.sunrise, null);
  assert.equal(s.sunset, null);
  assert.equal(isDaylight(new Date(2026, 5, 21, 12, 0, 0), arcticSummer), true);
  assert.equal(isDaylight(new Date(2026, 5, 21, 23, 0, 0), arcticSummer), false);
});
