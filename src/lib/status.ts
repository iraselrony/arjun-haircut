import type { BookingStatus } from './types';

/** Pill styling per status. Labels come from i18n (`stWaiting` etc). */
export const statusMeta: Record<BookingStatus, { labelKey: string; pill: string; faded: boolean }> = {
  waiting: {
    labelKey: 'stWaiting',
    pill: 'bg-charcoal-700 text-cream-200',
    faded: false,
  },
  in_service: {
    labelKey: 'stInService',
    pill: 'bg-orange-500/15 text-orange-300 ring-1 ring-orange-500/40',
    faded: false,
  },
  completed: {
    labelKey: 'stCompleted',
    pill: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40',
    faded: false,
  },
  skipped: {
    labelKey: 'stSkipped',
    pill: 'bg-cream-500/10 text-cream-400',
    faded: true,
  },
  cancelled: {
    labelKey: 'stCancelled',
    pill: 'bg-red-500/10 text-red-300/80',
    faded: true,
  },
};
