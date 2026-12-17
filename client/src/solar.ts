// 오프라인 일출·일몰 시각 계산 (NOAA 태양 위치 근사식)
export interface Coords {
  lat: number;
  lon: number;
}

export interface SunTimes {
  sunrise: Date | null;
  sunset: Date | null;
}

/** 기본 기준 위치: 서울 (개인 좌표는 코드에 두지 않는다) */
export const DEFAULT_COORDS: Coords = { lat: 37.5665, lon: 126.978 };

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;
const DAY_MS = 86_400_000;

function normDeg(deg: number): number {
  const v = deg % 360;
  return v < 0 ? v + 360 : v;
}

/** date 가 속한 로컬 날짜의 일출·일몰 시각을 구한다 (극지방 백야·극야에서는 null). */
export function sunTimes(date: Date, coords: Coords = DEFAULT_COORDS): SunTimes {
  const y = date.getFullYear();
  const m = date.getMonth();
  const d = date.getDate();
  const utcMidnightMs = Date.UTC(y, m, d, 0, 0, 0);
  const jd0 = utcMidnightMs / DAY_MS + 2440587.5;
  const jdNoon = jd0 + 0.5 - coords.lon / 360;
  const t = (jdNoon - 2451545.0) / 36525.0;

  const l0 = normDeg(280.46646 + t * (36000.76983 + t * 0.0003032));
  const meanAnom = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const ecc = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const mRad = meanAnom * RAD;
  const eqCenter =
    Math.sin(mRad) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(2 * mRad) * (0.019993 - 0.000101 * t) +
    Math.sin(3 * mRad) * 0.000289;
  const trueLong = l0 + eqCenter;
  const omega = 125.04 - 1934.136 * t;
  const lambda = trueLong - 0.00569 - 0.00478 * Math.sin(omega * RAD);

  const obliq0 = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const obliq = (obliq0 + 0.00256 * Math.cos(omega * RAD)) * RAD;
  const decl = Math.asin(Math.sin(obliq) * Math.sin(lambda * RAD));

  const yVar = Math.tan(obliq / 2) ** 2;
  const l0Rad = l0 * RAD;
  const eqTime =
    4 *
    DEG *
    (yVar * Math.sin(2 * l0Rad) -
      2 * ecc * Math.sin(mRad) +
      4 * ecc * yVar * Math.sin(mRad) * Math.cos(2 * l0Rad) -
      0.5 * yVar * yVar * Math.sin(4 * l0Rad) -
      1.25 * ecc * ecc * Math.sin(2 * mRad));

  const latRad = coords.lat * RAD;
  const cosHa = Math.cos(90.833 * RAD) / (Math.cos(latRad) * Math.cos(decl)) - Math.tan(latRad) * Math.tan(decl);
  if (cosHa > 1 || cosHa < -1 || Number.isNaN(cosHa)) {
    return { sunrise: null, sunset: null };
  }

  const haDeg = Math.acos(cosHa) * DEG;
  const solarNoonMin = 720 - 4 * coords.lon - eqTime;
  const sunriseMin = solarNoonMin - 4 * haDeg;
  const sunsetMin = solarNoonMin + 4 * haDeg;

  return {
    sunrise: new Date(utcMidnightMs + Math.round(sunriseMin * 60_000)),
    sunset: new Date(utcMidnightMs + Math.round(sunsetMin * 60_000)),
  };
}

/** 일출 이후 ~ 일몰 전이면 true (낮), 그 외는 false (밤). */
export function isDaylight(now: Date, coords: Coords = DEFAULT_COORDS): boolean {
  const { sunrise, sunset } = sunTimes(now, coords);
  if (!sunrise || !sunset) {
    const h = now.getHours();
    return h >= 6 && h < 18;
  }
  const t = now.getTime();
  return t >= sunrise.getTime() && t < sunset.getTime();
}

/** now 이후 가장 먼저 다가오는 일출 또는 일몰 시각을 반환한다. */
export function nextSunTransition(now: Date, coords: Coords = DEFAULT_COORDS): Date {
  const today = sunTimes(now, coords);
  const t = now.getTime();
  if (today.sunrise && t < today.sunrise.getTime()) return today.sunrise;
  if (today.sunset && t < today.sunset.getTime()) return today.sunset;

  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12, 0, 0);
  const nextDay = sunTimes(tomorrow, coords);
  if (nextDay.sunrise) return nextDay.sunrise;

  // 극지방 폴백: 다음 06:00 또는 18:00
  const h = now.getHours();
  if (h < 6) return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 6, 0, 0);
  if (h < 18) return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 18, 0, 0);
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 6, 0, 0);
}
