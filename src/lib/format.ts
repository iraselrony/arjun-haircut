export const TZ = 'Asia/Dhaka';

export function fmtTime(iso?: string | null): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: TZ,
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function fmtDateLong(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00+06:00`);
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(d);
}

export function fmtWait(mins?: number | null): string {
  if (mins === null || mins === undefined) return '—';
  if (mins <= 0) return 'Any moment';
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}h ${m}m` : `${h} hr`;
}

/** '08:00:00' → '8:00 AM' (00:00 → '12:00 AM' midnight) */
export function fmtTimeLabel(t?: string | null): string {
  if (!t) return '—';
  const [hRaw, mRaw] = t.split(':').map(Number);
  const h = hRaw % 24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(mRaw || 0).padStart(2, '0')} ${suffix}`;
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}
