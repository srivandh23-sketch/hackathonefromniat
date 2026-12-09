/**
 * Free, zero-key Open-Meteo Weather & Flood API integration with transparent fallback
 * to labelled DEMO data when offline.
 * Never presents rule-based risk classifications as official government emergency warnings.
 */

/**
 * Classifies logistics weather risk from rainfall (mm), wind speed (km/h), and river discharge (m3/s).
 * @param {number} rainfallMm
 * @param {number} windKmh
 * @param {number} [riverDischargeM3s=0]
 * @returns {'LOW'|'MODERATE'|'HIGH'}
 */
export function classifyWeatherRisk(rainfallMm, windKmh, riverDischargeM3s = 0) {
  if (rainfallMm >= 20 || windKmh >= 45 || riverDischargeM3s >= 250) return 'HIGH';
  if (rainfallMm >= 5 || windKmh >= 25 || riverDischargeM3s >= 80) return 'MODERATE';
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
  const riverDischargeM3s = highZone ? 42.5 : 14.0;
  return {
    area: zone.area,
    lat: zone.lat,
    lng: zone.lng,
    temperatureC,
    rainfallMm,
    windKmh,
    precipProb,
    riverDischargeM3s,
    forecastSummary: `DEMO DATA: Simulated next-hour precipitation chance ${precipProb}% with light-to-moderate coastal gusts.`,
    riskLevel: classifyWeatherRisk(rainfallMm, windKmh, riverDischargeM3s),
    source: 'DEMO Fallback (Simulated Weather)',
    fetchedAt: new Date().toLocaleTimeString(),
    lastSuccessAt: null,
    isDemo: true,
    error: null
  };
}

/**
 * Fetches free, no-key Open-Meteo Forecast + Flood River Discharge with 5s timeout.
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
    const forecastUrl =
      `https://api.open-meteo.com/v1/forecast` +
      `?latitude=${encodeURIComponent(zone.lat)}` +
      `&longitude=${encodeURIComponent(zone.lng)}` +
      `&current=temperature_2m,rain,wind_speed_10m` +
      `&hourly=precipitation_probability` +
      `&forecast_days=1`;

    const floodUrl =
      `https://flood-api.open-meteo.com/v1/flood` +
      `?latitude=${encodeURIComponent(zone.lat)}` +
      `&longitude=${encodeURIComponent(zone.lng)}` +
      `&daily=river_discharge` +
      `&forecast_days=1`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const [forecastResult, floodResult] = await Promise.allSettled([
      fetch(forecastUrl, { signal: controller.signal, referrerPolicy: 'no-referrer' }),
      fetch(floodUrl, { signal: controller.signal, referrerPolicy: 'no-referrer' })
    ]);
    clearTimeout(timer);

    if (forecastResult.status !== 'fulfilled' || !forecastResult.value.ok) {
      const status = forecastResult.status === 'fulfilled' ? `HTTP ${forecastResult.value.status}` : forecastResult.reason?.message;
      throw new Error(status || 'Weather request failed');
    }

    const data = await forecastResult.value.json();
    let riverDischargeM3s = 0;
    if (floodResult.status === 'fulfilled' && floodResult.value.ok) {
      const floodJson = await floodResult.value.json();
      const rawDischarge = floodJson?.daily?.river_discharge?.[0];
      if (Number.isFinite(Number(rawDischarge))) {
        riverDischargeM3s = Number(Number(rawDischarge).toFixed(1));
      }
    }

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
      riverDischargeM3s,
      forecastSummary: `Open-Meteo live: ${precipProb}% precip. chance, river discharge ${riverDischargeM3s} m3/s (prototype risk, not an official alert).`,
      riskLevel: classifyWeatherRisk(rainfallMm, windKmh, riverDischargeM3s),
      source: 'Open-Meteo Forecast + Flood API',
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
