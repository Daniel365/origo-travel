import { kbFetchJson } from '../client';

export interface ClimateRainyResult {
  rainyMonths: number[];
  monthlyMeanMm: number[];
  thresholdMm: number;
}

/** 近 5 年历史日均降水量求月均，月均 ≥100mm 且高于全年月均值的月份判为雨季月份。 */
export async function computeRainyMonths(lat: number, lng: number): Promise<ClimateRainyResult> {
  const end = new Date();
  end.setFullYear(end.getFullYear() - 1);
  end.setMonth(11, 31);
  const endStr = end.toISOString().slice(0, 10);
  const startYear = end.getFullYear() - 4;
  const startStr = `${startYear}-01-01`;
  const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&start_date=${startStr}&end_date=${endStr}&daily=precipitation_sum&timezone=auto`;
  const data = await kbFetchJson<{
    daily?: { time?: string[]; precipitation_sum?: (number | null)[] };
  }>(url);
  const times = data.daily?.time || [];
  const rains = data.daily?.precipitation_sum || [];
  if (!times.length) {
    return { rainyMonths: [], monthlyMeanMm: [], thresholdMm: 100 };
  }
  const sums = Array.from({ length: 12 }, () => 0);
  for (let i = 0; i < times.length; i++) {
    const month = Number(times[i].slice(5, 7)) - 1;
    const v = rains[i] || 0;
    if (month >= 0 && month < 12) sums[month] += v;
  }
  const meanMonthly = sums.map((v) => Number((v / 5).toFixed(1)));
  const avg = meanMonthly.reduce((a, b) => a + b, 0) / 12;
  const threshold = Math.max(100, avg);
  const rainyMonths = meanMonthly
    .map((v, idx) => ({ v, month: idx + 1 }))
    .filter((x) => x.v >= threshold && x.v >= 100)
    .map((x) => x.month);
  return { rainyMonths, monthlyMeanMm: meanMonthly, thresholdMm: Number(threshold.toFixed(1)) };
}
