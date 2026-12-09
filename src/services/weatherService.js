/**
 * Open-Meteo weather integration with transparent fallback to labelled DEMO weather data.
 * Never presents rule-based risk classifications as official government emergency warnings.
 */

/**
 * Classifies logistics weather risk from rainfall (mm) and wind speed (km/h).
 * @param {number} rainfallMm
 * @param {number} windKmh
 * @returns {'LOW'|'MODERATE'|'HIGH'}
 */
export function classifyWeatherRisk(rainfallMm, windKmh) {
  if (rainfallMm >= 20 || windKmh >= 45) return 'HIGH';
  if (rainfallMm >= 5 || windKmh >= 25) return 'MODERATE';
  return 'LOW';
}

/**
 * Returns recommended prototype convoy speed (km/h) for a given weather risk level.
 * @param {'LOW'|'MODERATE'|'HIGH'} riskLevel
 * @returns {number}
 */
export function getWeatherConvoySpeedKmh(riskLevel) {
  if (riskLevel === 'HIGH') return 22;
  if (riskLevel === 'MODERATE') return 28;
  return 35;
}

/**
 * Builds labelled simulated DEMO weather when live Open-Meteo is offline or forced.
 * @param {{area?: string, lat: number, lng: number, priority?: string}} zone
 */
export function buildDemoWeather(zone) {
  const highZone = zone.priority === 'High' && zone.lat < 13.0;
  const temperatureC = highZone ? 27.4 : 29.8;
  const rainfallMm = highZone ? 14.2 : 3.4;
  const windKmh = highZone ? 28.5 : 16.2;
  const precipProb = highZone ? 72 : 25;
  return {
    area: zone.area,
    lat: zone.lat,
    lng: zone.lng,
    temperatureC,
    rainfallMm,
    windKmh,
    precipProb,
    forecastSummary: `DEMO DATA: Simulated next-hour precipitation chance ${precipProb}% with light-to-moderate coastal gusts.`,
    riskLevel: classifyWeatherRisk(rainfallMm, windKmh),
    source: 'DEMO Fallback (Simulated Weather)',
    fetchedAt: new Date().toLocaleTimeString(),
    lastSuccessAt: null,
    isDemo: true,
    error: null
  };
}

/**
 * Fetches live forecast data from Open-Meteo (no API key) with 5s timeout and offline fallback.
 * @param {{area?: string, lat: number, lng: number, priority?: string}} zone
 * @param {{forceDemo?: boolean, lastSuccessAt?: string|null}} [options]
 */
export async function fetchWeatherForZone(zone, { forceDemo = false, lastSuccessAt = null } = {}) {
  if (forceDemo) {
    const demo = buildDemoWeather(zone);
    demo.lastSuccessAt = lastSuccessAt;
    return demo;
  }

  try {
    const url =
      `https://api.open-meteo.com/v1/forecast` +
      `?latitude=${encodeURIComponent(zone.lat)}` +
      `&longitude=${encodeURIComponent(zone.lng)}` +
      `&current=temperature_2m,rain,wind_speed_10m` +
      `&hourly=precipitation_probability` +
      `&forecast_days=1`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal, referrerPolicy: 'no-referrer' });
    clearTimeout(timer);

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    const temperatureC = Number(data?.current?.temperature_2m ?? 28.0);
    const rainfallMm = Number(data?.current?.rain ?? 0);
    const windKmh = Number(data?.current?.wind_speed_10m ?? 0);
    const precipProb = Number(data?.hourly?.precipitation_probability?.[0] ?? 0);
    const nowTime = new Date().toLocaleTimeString();

    return {
      area: zone.area,
      lat: zone.lat,
      lng: zone.lng,
      temperatureC,
      rainfallMm,
      windKmh,
      precipProb,
      forecastSummary: `Open-Meteo forecast: ${precipProb}% precipitation probability next hour (prototype weather risk, not an official alert).`,
      riskLevel: classifyWeatherRisk(rainfallMm, windKmh),
      source: 'Open-Meteo Live API',
      fetchedAt: nowTime,
      lastSuccessAt: nowTime,
      isDemo: false,
      error: null
    };
  } catch (err) {
    const fallback = buildDemoWeather(zone);
    fallback.source = `DEMO Fallback (Open-Meteo unreachable: ${err.message})`;
    fallback.lastSuccessAt = lastSuccessAt;
    fallback.error = err.message;
    return fallback;
  }
}
