import { fetchWeatherForZone, classifyWeatherRisk } from '../services/weatherService.js';

/**
 * AGENT 1: Weather Monitor Agent
 * Evaluates current rainfall, wind, and precipitation forecast using Open-Meteo or DEMO fallback.
 * Risk classification is a rule-based logistics indicator, not an official emergency warning.
 */
export const WeatherMonitorAgent = {
  name: 'Weather Monitor Agent',
  classifyRisk: classifyWeatherRisk,

  async run(zone, options = {}) {
    const weather = await fetchWeatherForZone(zone, {
      forceDemo: Boolean(options.forceDemoWeather),
      lastSuccessAt: options.lastSuccessAt || null
    });
    return {
      agent: this.name,
      weather,
      summary: `Risk ${weather.riskLevel} (Rain ${weather.rainfallMm} mm, Wind ${weather.windKmh} km/h, Source: ${weather.source}).`
    };
  }
};
