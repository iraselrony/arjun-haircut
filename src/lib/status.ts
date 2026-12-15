import type { BookingStatus } from './types';

export const statusMeta: Record<BookingStatus, { label: string; pill: string; faded: boolean }> = {
  waiting: {
    label: 'Waiting',
    pill: 'bg-charcoal-700 text-cream-200',
    faded: false,
  },
  in_service: {
    label: 'In Service',
    pill: 'bg-orange-500/15 text-orange-300 ring-1 ring-orange-500/40',
    faded: false,
  },
  completed: {
    label: 'Completed',
    pill: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40',
    faded: false,
  },
  skipped: {
    label: 'Skipped',
    pill: 'bg-cream-500/10 text-cream-400',
    faded: true,
  },
  cancelled: {
    label: 'Cancelled',
    pill: 'bg-red-500/10 text-red-300/80',
    faded: true,
  },
};
