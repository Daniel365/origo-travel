/** Product dates (trip start, daily quota) follow China time regardless of server TZ. */
export const BUSINESS_TIME_ZONE = 'Asia/Shanghai';
const BUSINESS_UTC_OFFSET = '+08:00';
const DAY_MS = 86_400_000;

export function businessDate({
  offsetDays = 0,
  now = new Date(),
}: { offsetDays?: number; now?: Date } = {}): string {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(now.getTime() + offsetDays * DAY_MS));
}

export function businessDayStart({ date }: { date: string }): Date {
  return new Date(`${date}T00:00:00${BUSINESS_UTC_OFFSET}`);
}
