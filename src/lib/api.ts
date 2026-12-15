import type { Booking, QueueState } from './types';

const BASE = '/api/q';

export class ApiError extends Error {
  code?: string;
  status: number;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function parse<T>(res: Response): Promise<T> {
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* non-JSON error page */
  }
  if (!res.ok) {
    throw new ApiError(data?.error || 'Something went wrong. Please try again.', res.status, data?.code);
  }
  return data as T;
}

export async function fetchQueue(admin = false, signal?: AbortSignal): Promise<QueueState> {
  const action = admin ? 'admin_queue' : 'queue';
  const res = await fetch(`${BASE}?action=${action}&t=${Date.now()}`, { cache: 'no-store', signal });
  return parse<QueueState>(res);
}

async function post<T>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`${BASE}?action=${encodeURIComponent(action)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  return parse<T>(res);
}

export const api = {
  book: (name: string, phone: string, slot?: string) => post<{ booking: Booking }>('book', { name, phone, slot }),
  lookup: (phone: string) => post<{ booking: Booking }>('lookup', { phone }),
  start: (bookingId: string) => post('start', { booking_id: bookingId }),
  complete: (bookingId: string) => post('complete', { booking_id: bookingId }),
  skip: (bookingId: string) => post('skip', { booking_id: bookingId }),
  restore: (bookingId: string) => post('restore', { booking_id: bookingId }),
  cancel: (bookingId: string) => post('cancel', { booking_id: bookingId }),
  reassign: (bookingId: string, barberId: string) => post('reassign', { booking_id: bookingId, barber_id: barberId }),
  swap: (aId: string, bId: string) => post('swap', { a_id: aId, b_id: bId }),
  walkin: (name: string, phone?: string, barberId?: string) =>
    post<{ booking: Booking }>('walkin', { name, phone, barber_id: barberId }),
  barberUpdate: (barberId: string, patch: { name?: string; is_active?: boolean }) =>
    post('barber_update', { barber_id: barberId, ...patch }),
  settings: (patch: {
    default_service_duration?: number;
    booking_enabled?: boolean;
    queue_closed?: boolean;
  }) => post('settings', patch),
};
