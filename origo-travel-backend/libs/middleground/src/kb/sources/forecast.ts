import { kbFetchJson } from '../client';

export interface ForecastDay {
  date: string;
  tempMax: number | null;
  tempMin: number | null;
  precipProb: number | null;
  uvMax: number | null;
}

export interface WeatherForecast14d {
  timezone: string;
  days: ForecastDay[];
  sourceUrl: string;
}

export async function fetch14dForecast(lat: number, lng: number): Promise<WeatherForecast14d> {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lng),
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max',
    timezone: 'auto',
    forecast_days: '16',
  });
  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  const data = await kbFetchJson<{
    timezone?: string;
    daily?: {
      time?: string[];
      temperature_2m_max?: (number | null)[];
      temperature_2m_min?: (number | null)[];
      precipitation_probability_max?: (number | null)[];
      uv_index_max?: (number | null)[];
    };
  }>(url);
  const d = data.daily || {};
  const times = d.time || [];
  const days: ForecastDay[] = times.slice(0, 14).map((date, i) => ({
    date,
    tempMax: d.temperature_2m_max?.[i] ?? null,
    tempMin: d.temperature_2m_min?.[i] ?? null,
    precipProb: d.precipitation_probability_max?.[i] ?? null,
    uvMax: d.uv_index_max?.[i] ?? null,
  }));
  if (!days.length) throw new Error('Open-Meteo forecast 返回空 daily');
  return {
    timezone: data.timezone || 'auto',
    days,
    sourceUrl: url,
  };
}
