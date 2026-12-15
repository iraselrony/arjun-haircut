import type { Lang } from './i18n';
import { toBn } from './i18n';

export const TZ = 'Asia/Dhaka';

const BN_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

const BN_WEEKDAYS = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];

const EN_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const EN_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** Dhaka wall-clock parts: y, m (1-12), d, weekday (0=Sun), hh (0-23), mm */
function dhakaParts(date: Date) {
  const f = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const p: Record<string, string> = {};
  for (const part of f.formatToParts(date)) p[part.type] = part.value;
  const weekdayF = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short' });
  const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const weekday = map[weekdayF.format(date)] ?? 0;
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), weekday, hh: Number(p.hour), mm: Number(p.minute) };
}

function bnPeriod(hh: number): string {
  if (hh < 6) return 'রাত';
  if (hh < 12) return 'সকাল';
  if (hh < 16) return 'দুপুর';
  if (hh < 18) return 'বিকাল';
  return 'রাত';
}

export function fmtTime(iso: string | null | undefined, lang: Lang): string {
  if (!iso) return '—';
  const { hh, mm } = dhakaParts(new Date(iso));
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  const clock = `${h12}:${String(mm).padStart(2, '0')}`;
  if (lang === 'bn') return `${bnPeriod(hh)} ${toBn(clock)}`;
  return `${clock} ${hh >= 12 ? 'PM' : 'AM'}`;
}

export function fmtDateLong(dateStr: string, lang: Lang): string {
  const { y, m, d, weekday } = dhakaParts(new Date(`${dateStr}T12:00:00+06:00`));
  if (lang === 'bn') return `${BN_WEEKDAYS[weekday]}, ${toBn(d)} ${BN_MONTHS[m - 1]} ${toBn(y)}`;
  return `${EN_WEEKDAYS[weekday]}, ${d} ${EN_MONTHS[m - 1]} ${y}`;
}

export function fmtWait(mins: number | null | undefined, lang: Lang): string {
  if (mins === null || mins === undefined) return '—';
  if (mins <= 0) return lang === 'bn' ? 'যেকোনো সময়' : 'Any moment';
  if (mins < 60) return lang === 'bn' ? `${toBn(mins)} মিনিট` : `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (lang === 'bn') return m ? `${toBn(h)} ঘণ্টা ${toBn(m)} মিনিট` : `${toBn(h)} ঘণ্টা`;
  return m ? `${h}h ${m}m` : `${h} hr`;
}

/** '08:00:00' → '8:00 AM' / 'সকাল ৮:০০' (00:00 → midnight) */
export function fmtTimeLabel(t: string | null | undefined, lang: Lang): string {
  if (!t) return '—';
  const [hRaw, mRaw] = t.split(':').map(Number);
  const hh = hRaw % 24;
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  const clock = `${h12}:${String(mRaw || 0).padStart(2, '0')}`;
  if (lang === 'bn') return `${bnPeriod(hh)} ${toBn(clock)}`;
  return `${clock} ${hh >= 12 ? 'PM' : 'AM'}`;
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Bangla-locale-friendly helper: today's upcoming 30-minute appointment slots */
export function nextSlots(lang: Lang, count = 16): { iso: string; label: string }[] {
  const now = new Date();
  const p = dhakaParts(now);
  const nowMin = p.hh * 60 + p.mm;
  const first = Math.floor(nowMin / 30) * 30 + 30;
  const out: { iso: string; label: string }[] = [];
  for (let m = first; m <= 23 * 60 + 30 && out.length < count; m += 30) {
    const hh = Math.floor(m / 60);
    const mm = m % 60;
    const iso = new Date(Date.UTC(p.y, p.m - 1, p.d, hh - 6, mm)).toISOString();
    out.push({ iso, label: fmtTime(iso, lang) });
  }
  return out;
}

/** Locale-aware 2-digit queue number: 01 / ০১ */
export function fmtQueue(n: number, lang: Lang): string {
  return lang === 'bn' ? toBn(pad2(n)) : pad2(n);
}
