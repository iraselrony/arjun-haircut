import { Pool } from 'pg';

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

type BookingStatus = 'waiting' | 'in_service' | 'completed' | 'skipped' | 'cancelled';

interface SettingsRow {
  opening_time: string;
  booking_start_time: string;
  closing_time: string;
  default_service_duration: number;
  booking_enabled: boolean;
  salon_timezone: string;
  queue_closed: boolean;
}

interface BarberRow {
  id: string;
  name: string;
  is_active: boolean;
  created_at: string;
}

interface BookingRow {
  id: string;
  customer_id: string;
  booking_date: string;
  queue_number: number;
  assigned_barber_id: string | null;
  status: BookingStatus;
  estimated_start_time: string | null;
  scheduled_for: string | null;
  booked_at: string;
  service_started_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  display_name: string;
  phone?: string | null;
}

type Queryable = { query: (text: string, params?: unknown[]) => Promise<{ rows: any[] }> };

/* ------------------------------------------------------------------ */
/* Database pool                                                       */
/* ------------------------------------------------------------------ */

let pool: Pool | null = null;

function getPool(): Pool {
  if (!pool) {
    const cs = process.env.DATABASE_URL;
    if (!cs) throw new Error('DATABASE_URL is not configured');
    const clean = cs.replace(/^["']|["']$/g, '').split('?')[0] + '?sslmode=require';
    pool = new Pool({ connectionString: clean, max: 3, idleTimeoutMillis: 10_000 });
  }
  return pool;
}

/* ------------------------------------------------------------------ */
/* Time helpers (Asia/Dhaka — fixed UTC+6, no DST)                     */
/* ------------------------------------------------------------------ */

const TZ = 'Asia/Dhaka';

export function dhakaNow(now: Date = new Date()): { date: string; minutes: number } {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const p: Record<string, string> = {};
  for (const part of f.formatToParts(now)) p[part.type] = part.value;
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    minutes: Number(p.hour) * 60 + Number(p.minute),
  };
}

function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  const total = h * 60 + (m || 0);
  return total === 0 ? 1440 : total; // 00:00 closing = midnight = end of day
}

function normalizePhone(raw: unknown): string {
  return String(raw ?? '').replace(/\D/g, '').slice(0, 15);
}

function normalizeName(raw: unknown): string {
  return String(raw ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
}

function iso(v: Date | string | null): string | null {
  if (!v) return null;
  return v instanceof Date ? v.toISOString() : new Date(v).toISOString();
}

/* ------------------------------------------------------------------ */
/* State computation: ETAs, people ahead, per-barber workload          */
/* ------------------------------------------------------------------ */

const ACTIVE: BookingStatus[] = ['waiting', 'in_service'];

function computeState(
  bookings: BookingRow[],
  barbers: BarberRow[],
  durationMinutes: number,
  nowMs: number,
) {
  const byBarber: Record<string, BookingRow[]> = {};
  for (const b of bookings) {
    if (!ACTIVE.includes(b.status) || !b.assigned_barber_id) continue;
    (byBarber[b.assigned_barber_id] ||= []).push(b);
  }

  // Shared public queue order → people ahead of each booking
  const activeSorted = bookings
    .filter((b) => ACTIVE.includes(b.status))
    .slice()
    .sort((a, b) => a.queue_number - b.queue_number);
  const ahead: Record<string, number> = {};
  activeSorted.forEach((b, i) => (ahead[b.id] = i));

  const est: Record<string, { startMs: number; waitMinutes: number }> = {};
  const workloads: Record<string, number> = {};

  // Barber workload — used only to balance new bookings across barbers.
  for (const barber of barbers) {
    const list = byBarber[barber.id] || [];
    let minutes = 0;
    for (const b of list) {
      if (b.status === 'in_service') {
        const started = b.service_started_at ? new Date(b.service_started_at).getTime() : nowMs;
        minutes += Math.max(0, started + durationMinutes * 60_000 - nowMs) / 60_000;
      } else {
        minutes += durationMinutes;
      }
    }
    workloads[barber.id] = Math.round(minutes);
  }

  // Public ETA — one shared queue, one slot per customer in queue order.
  // The first slot is the current service's start time (or now), every
  // following waiting customer gets the next slot (+ haircut duration).
  // Customers who picked an appointment slot keep their own clock time.
  const waitingOrdered = activeSorted
    .filter((b) => b.status === 'waiting')
    .slice()
    .sort((a, b) => {
      const ta = a.scheduled_for ? Math.max(new Date(a.scheduled_for).getTime(), nowMs) : nowMs;
      const tb = b.scheduled_for ? Math.max(new Date(b.scheduled_for).getTime(), nowMs) : nowMs;
      return ta - tb || a.queue_number - b.queue_number;
    });
  const sequence = [...activeSorted.filter((b) => b.status === 'in_service'), ...waitingOrdered];

  let cursor = nowMs;
  for (const b of sequence) {
    if (b.status === 'in_service') {
      const started = b.service_started_at ? new Date(b.service_started_at).getTime() : nowMs;
      cursor = Math.max(cursor, started) + durationMinutes * 60_000;
    } else {
      const sched = b.scheduled_for ? new Date(b.scheduled_for).getTime() : 0;
      const startMs = Math.max(cursor, nowMs, sched);
      est[b.id] = { startMs, waitMinutes: Math.max(0, Math.round((startMs - nowMs) / 60_000)) };
      cursor = startMs + durationMinutes * 60_000;
    }
  }

  const counts: Record<string, { waiting: number; in_service: number }> = {};
  for (const barber of barbers) {
    const list = byBarber[barber.id] || [];
    counts[barber.id] = {
      waiting: list.filter((b) => b.status === 'waiting').length,
      in_service: list.filter((b) => b.status === 'in_service').length,
    };
  }

  return { est, ahead, workloads, counts };
}

function pickBarber(barbers: BarberRow[], workloads: Record<string, number>): BarberRow | null {
  const active = barbers.filter((b) => b.is_active);
  if (!active.length) return null;
  return active
    .slice()
    .sort((a, b) => {
      const w = (workloads[a.id] ?? 0) - (workloads[b.id] ?? 0);
      if (w !== 0) return w;
      const c = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      if (c !== 0) return c;
      return a.id.localeCompare(b.id);
    })[0];
}

/* ------------------------------------------------------------------ */
/* Data loading                                                        */
/* ------------------------------------------------------------------ */

async function getSettings(db: Queryable): Promise<SettingsRow> {
  let res = await db.query('select * from salon_settings where id = 1');
  if (!res.rows[0]) {
    await db.query('insert into salon_settings (id) values (1) on conflict (id) do nothing');
    res = await db.query('select * from salon_settings where id = 1');
  }
  return res.rows[0] as SettingsRow;
}

async function getBarbers(db: Queryable): Promise<BarberRow[]> {
  const res = await db.query('select * from salon_barbers order by created_at asc, name asc');
  return res.rows as BarberRow[];
}

async function getBookings(db: Queryable, date: string): Promise<BookingRow[]> {
  const res = await db.query(
    `select b.id, b.customer_id, b.booking_date::text as booking_date, b.queue_number,
            b.assigned_barber_id, b.status, b.estimated_start_time, b.scheduled_for, b.booked_at,
            b.service_started_at, b.completed_at, b.cancelled_at, c.name as display_name, c.phone
       from salon_bookings b
       join salon_customers c on c.id = b.customer_id
      where b.booking_date = $1
      order by b.queue_number asc`,
    [date],
  );
  return res.rows as BookingRow[];
}

/**
 * The front of the queue is always "in service": if nobody is currently being
 * served, the lowest waiting queue number is promoted automatically.
 */
async function autoPromote(db: Queryable, date: string): Promise<void> {
  const active = await db.query(
    `select id from salon_bookings where booking_date = $1 and status = 'in_service' limit 1`,
    [date],
  );
  if (active.rows.length) return;
  // Skip future appointments — only someone who is due now can be in service.
  const next = await db.query(
    `select id from salon_bookings
      where booking_date = $1 and status = 'waiting'
        and (scheduled_for is null or scheduled_for <= now())
      order by queue_number asc limit 1`,
    [date],
  );
  if (!next.rows[0]) return;
  await db.query(
    `update salon_bookings
        set status = 'in_service', service_started_at = coalesce(service_started_at, now())
      where id = $1 and status = 'waiting'`,
    [next.rows[0].id],
  );
}

function publicBooking(
  b: BookingRow,
  est: ReturnType<typeof computeState>['est'],
  ahead: Record<string, number>,
  barberNames: Record<string, string>,
  nowMs: number,
  includePhone = false,
) {
  const e = est[b.id];
  let estimated: string | null = iso(b.estimated_start_time);
  let waitMinutes: number | null = null;
  if (b.status === 'waiting' && e) {
    estimated = new Date(e.startMs).toISOString();
    waitMinutes = e.waitMinutes;
  } else if (b.status === 'waiting') {
    waitMinutes = 0;
  } else if (b.status === 'in_service') {
    estimated = iso(b.service_started_at);
    waitMinutes = 0;
  } else {
    estimated = b.completed_at ? iso(b.completed_at) : estimated;
  }
  if (b.status === 'waiting' && !estimated) estimated = new Date(nowMs).toISOString();
  return {
    id: b.id,
    queue_number: b.queue_number,
    display_name: b.display_name,
    assigned_barber_id: b.assigned_barber_id,
    barber_name: b.assigned_barber_id ? barberNames[b.assigned_barber_id] ?? '—' : '—',
    status: b.status,
    estimated_start_time: estimated,
    scheduled_for: iso(b.scheduled_for),
    wait_minutes: waitMinutes,
    people_ahead: b.status === 'waiting' ? ahead[b.id] ?? 0 : 0,
    ...(includePhone ? { phone: b.phone ?? null } : {}),
  };
}

function formatTime12(t: string): string {
  const [hRaw, mRaw] = t.split(':').map(Number);
  const h = hRaw % 24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(mRaw || 0).padStart(2, '0')} ${suffix}`;
}

/* ------------------------------------------------------------------ */
/* Queue payload                                                       */
/* ------------------------------------------------------------------ */

async function loadQueue(db: Queryable, includePhone = false) {
  const now = new Date();
  const nowMs = now.getTime();
  const { date, minutes } = dhakaNow(now);
  const settings = await getSettings(db);
  await autoPromote(db, date);
  const [barbers, bookings] = await Promise.all([getBarbers(db), getBookings(db, date)]);
  const duration = settings.default_service_duration;
  const computed = computeState(bookings, barbers, duration, nowMs);
  const barberNames: Record<string, string> = {};
  for (const b of barbers) barberNames[b.id] = b.name;

  const openMin = timeToMinutes(settings.opening_time);
  const closeMin = timeToMinutes(settings.closing_time);
  const salonOpen = minutes >= openMin && minutes < closeMin;
  const blockReason = openingBlock(settings, minutes);

  const stats = {
    waiting: bookings.filter((b) => b.status === 'waiting').length,
    in_service: bookings.filter((b) => b.status === 'in_service').length,
    completed: bookings.filter((b) => b.status === 'completed').length,
    total: bookings.filter((b) => b.status !== 'cancelled').length,
  };

  return {
    server_time: now.toISOString(),
    business_date: date,
    timezone: settings.salon_timezone || TZ,
    salon_open: salonOpen,
    booking_allowed: blockReason === null,
    booking_block_reason: blockReason,
    settings: {
      opening_time: settings.opening_time,
      booking_start_time: settings.booking_start_time,
      closing_time: settings.closing_time,
      default_service_duration: duration,
      booking_enabled: settings.booking_enabled,
      queue_closed: settings.queue_closed,
      salon_timezone: settings.salon_timezone,
    },
    stats,
    barbers: barbers.map((b) => ({
      id: b.id,
      name: b.name,
      is_active: b.is_active,
      workload_minutes: computed.workloads[b.id] ?? 0,
      waiting: computed.counts[b.id]?.waiting ?? 0,
      in_service: computed.counts[b.id]?.in_service ?? 0,
    })),
    bookings: bookings.map((b) => publicBooking(b, computed.est, computed.ahead, barberNames, nowMs, includePhone)),
  };
}

function openingBlock(settings: SettingsRow, minutes: number): string | null {
  if (settings.queue_closed) return 'The queue is closed for today.';
  if (!settings.booking_enabled) return 'Online booking is paused by the salon.';
  const start = timeToMinutes(settings.booking_start_time);
  if (minutes < start) return `Booking opens at ${formatTime12(settings.booking_start_time)}.`;
  const open = timeToMinutes(settings.opening_time);
  if (minutes < open) return `Salon opens at ${formatTime12(settings.opening_time)}.`;
  return null;
}

/* ------------------------------------------------------------------ */
/* Booking creation                                                    */
/* ------------------------------------------------------------------ */

function fail(status: number, error: string, extra: Record<string, unknown> = {}) {
  return { status, body: { error, ...extra } };
}

async function createBooking(input: {
  name: unknown;
  phone: unknown;
  walkIn?: boolean;
  barberId?: unknown;
  slot?: unknown;
}) {
  const name = normalizeName(input.name);
  const phoneRaw = normalizePhone(input.phone);
  const isWalkIn = Boolean(input.walkIn);
  const requestedBarber = typeof input.barberId === 'string' && input.barberId ? input.barberId : null;

  if (name.length < 2) return fail(400, 'Please enter your name.');
  if (!isWalkIn && phoneRaw.length < 10) return fail(400, 'Please enter a valid mobile number.');
  if (!isWalkIn && phoneRaw.length > 11 && phoneRaw.startsWith('88')) {
    // strip leading country code
  }
  const phone = phoneRaw.startsWith('88') && phoneRaw.length > 11 ? phoneRaw.slice(2) : phoneRaw;

  const now = new Date();
  const nowMs = now.getTime();
  const { date, minutes } = dhakaNow(now);

  const client = await getPool().connect();
  let released = false;
  try {
    await client.query('BEGIN');
    await client.query('select pg_advisory_xact_lock(8827, hashtext($1))', [date]);

    const settings = await getSettings(client);
    if (!isWalkIn) {
      const block = openingBlock(settings, minutes);
      if (block) {
        await client.query('ROLLBACK');
        return fail(403, block, { code: 'BOOKING_CLOSED' });
      }
    }

    // Optional appointment slot chosen by the customer ("I'll come at 4 PM")
    let scheduledFor: string | null = null;
    if (input.slot !== undefined && input.slot !== null && String(input.slot) !== '') {
      const slotDate = new Date(String(input.slot));
      if (Number.isNaN(slotDate.getTime())) {
        await client.query('ROLLBACK');
        return fail(400, 'Invalid slot time.');
      }
      const sp = dhakaNow(slotDate);
      if (sp.date !== date) {
        await client.query('ROLLBACK');
        return fail(400, 'Slot must be today.');
      }
      if (slotDate.getTime() < nowMs - 60_000) {
        await client.query('ROLLBACK');
        return fail(400, 'That slot time has already passed.');
      }
      if (sp.minutes >= timeToMinutes(settings.closing_time)) {
        await client.query('ROLLBACK');
        return fail(400, 'Slot must be before closing time.');
      }
      scheduledFor = slotDate.toISOString();
    }

    // Duplicate guard: same phone, same business day, not cancelled
    if (phone) {
      const dup = await client.query(
        `select b.id, b.queue_number, b.status, c.name
           from salon_bookings b join salon_customers c on c.id = b.customer_id
          where b.booking_date = $1 and c.phone = $2 and b.status <> 'cancelled'
          order by b.booked_at desc limit 1`,
        [date, phone],
      );
      if (dup.rows[0]) {
        await client.query('ROLLBACK');
        return fail(409, `This mobile number already has queue #${dup.rows[0].queue_number} today.`, {
          code: 'DUPLICATE_BOOKING',
          existing_booking_id: dup.rows[0].id,
        });
      }
    }

    const barbers = await getBarbers(client);
    const bookings = await getBookings(client, date);
    const computed = computeState(bookings, barbers, settings.default_service_duration, nowMs);
    let barber: BarberRow | null;
    if (requestedBarber) {
      barber = barbers.find((b) => b.id === requestedBarber && b.is_active) ?? null;
      if (!barber) {
        await client.query('ROLLBACK');
        return fail(400, 'Selected barber is not available.', { code: 'BARBER_UNAVAILABLE' });
      }
    } else {
      barber = pickBarber(barbers, computed.workloads);
    }
    if (!barber) {
      await client.query('ROLLBACK');
      return fail(409, 'No barber is currently available. Please ask the counter.', { code: 'NO_BARBER' });
    }

    const q = await client.query(
      `select coalesce(max(queue_number), 0) + 1 as next from salon_bookings where booking_date = $1`,
      [date],
    );
    const queueNumber = Number(q.rows[0].next);

    // Find or create customer (phone-based identity)
    let customerId: string | null = null;
    if (phone) {
      const found = await client.query(
        `select id from salon_customers where phone = $1 order by created_at desc limit 1`,
        [phone],
      );
      if (found.rows[0]) {
        customerId = found.rows[0].id;
        await client.query('update salon_customers set name = $2 where id = $1', [customerId, name]);
      }
    }
    if (!customerId) {
      const inserted = await client.query(
        `insert into salon_customers (name, phone) values ($1, $2) returning id`,
        [name, phone || null],
      );
      customerId = inserted.rows[0].id;
    }

    const estStartMs = scheduledFor
      ? new Date(scheduledFor).getTime()
      : nowMs + (computed.workloads[barber.id] ?? 0) * 60_000;
    const inserted = await client.query(
      `insert into salon_bookings
         (customer_id, booking_date, queue_number, assigned_barber_id, status, estimated_start_time, scheduled_for, booked_at)
       values ($1, $2, $3, $4, 'waiting', $5, $6, $7)
       returning id`,
      [
        customerId,
        date,
        queueNumber,
        barber.id,
        new Date(estStartMs).toISOString(),
        scheduledFor,
        now.toISOString(),
      ],
    );
    const bookingId = inserted.rows[0].id;
    await client.query('COMMIT');

    // Release the transaction connection before any pooled reads/writes,
    // otherwise concurrent bookings can exhaust the pool.
    client.release();
    released = true;

    await refreshEstimates(date);

    const fresh = await loadBookingDetail(bookingId);
    return { status: 200, body: { booking: fresh } };
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    throw err;
  } finally {
    if (!released) client.release();
  }
}

async function loadBookingDetail(bookingId: string) {
  const db = getPool();
  const res = await db.query(
    `select b.booking_date::text as booking_date from salon_bookings b where b.id = $1`,
    [bookingId],
  );
  if (!res.rows[0]) return null;
  const date = res.rows[0].booking_date;
  const state = await loadQueue(db);
  if (date !== state.business_date) {
    // Historical booking — return stored record only
    const old = await db.query(
      `select b.id, b.queue_number, b.status, b.assigned_barber_id, b.estimated_start_time,
              b.booked_at, b.service_started_at, b.completed_at, c.name as display_name
         from salon_bookings b join salon_customers c on c.id = b.customer_id where b.id = $1`,
      [bookingId],
    );
    const r = old.rows[0];
    const barber = r.assigned_barber_id
      ? (await db.query('select name from salon_barbers where id = $1', [r.assigned_barber_id])).rows[0]
      : null;
    return {
      id: r.id,
      queue_number: r.queue_number,
      display_name: r.display_name,
      assigned_barber_id: r.assigned_barber_id,
      barber_name: barber?.name ?? '—',
      status: r.status,
      estimated_start_time: iso(r.estimated_start_time),
      wait_minutes: null,
      people_ahead: 0,
      booking_date: date,
    };
  }
  const found = state.bookings.find((b) => b.id === bookingId);
  return found ? { ...found, booking_date: date } : null;
}

async function refreshEstimates(date: string) {
  const db = getPool();
  const nowMs = Date.now();
  const settings = await getSettings(db);
  const [barbers, bookings] = await Promise.all([getBarbers(db), getBookings(db, date)]);
  const computed = computeState(bookings, barbers, settings.default_service_duration, nowMs);

  for (const b of bookings) {
    if (b.status !== 'waiting') continue;
    const e = computed.est[b.id];
    if (!e) continue;
    await db.query('update salon_bookings set estimated_start_time = $2 where id = $1', [
      b.id,
      new Date(e.startMs).toISOString(),
    ]);
  }
}

/* ------------------------------------------------------------------ */
/* Admin mutations                                                     */
/* ------------------------------------------------------------------ */

async function loadBookingRow(db: Queryable, id: string): Promise<BookingRow | null> {
  const res = await db.query(
    `select b.id, b.customer_id, b.booking_date::text as booking_date, b.queue_number,
            b.assigned_barber_id, b.status, b.estimated_start_time, b.booked_at,
            b.service_started_at, b.completed_at, b.cancelled_at, c.name as display_name
       from salon_bookings b join salon_customers c on c.id = b.customer_id
      where b.id = $1`,
    [id],
  );
  return (res.rows[0] as BookingRow) || null;
}

async function adminAction(action: string, body: Record<string, any>) {
  const db = getPool();
  const id = String(body.booking_id ?? '');
  const booking = id ? await loadBookingRow(db, id) : null;

  switch (action) {
    case 'start': {
      if (!booking) return fail(404, 'Booking not found.');
      if (booking.status !== 'waiting') return fail(409, 'Only waiting customers can be started.');
      if (!booking.assigned_barber_id) return fail(409, 'No barber assigned.');
      const busy = await db.query(
        `select id, queue_number from salon_bookings
          where booking_date = $1 and assigned_barber_id = $2
            and status = 'in_service' and id <> $3 limit 1`,
        [booking.booking_date, booking.assigned_barber_id, booking.id],
      );
      if (busy.rows[0]) {
        return fail(409, `Barber is already serving queue #${busy.rows[0].queue_number}.`);
      }
      await db.query(
        `update salon_bookings set status = 'in_service', service_started_at = now() where id = $1`,
        [booking.id],
      );
      await refreshEstimates(booking.booking_date);
      return { status: 200, body: { ok: true } };
    }

    case 'complete': {
      if (!booking) return fail(404, 'Booking not found.');
      if (booking.status !== 'in_service' && booking.status !== 'waiting') {
        return fail(409, 'Only a waiting or in-service customer can be completed.');
      }
      await db.query(
        `update salon_bookings
            set status = 'completed',
                service_started_at = coalesce(service_started_at, now()),
                completed_at = now()
          where id = $1`,
        [booking.id],
      );
      await refreshEstimates(booking.booking_date);
      return { status: 200, body: { ok: true } };
    }

    case 'skip': {
      if (!booking) return fail(404, 'Booking not found.');
      if (booking.status !== 'waiting' && booking.status !== 'in_service') {
        return fail(409, 'Only waiting or in-service customers can be skipped.');
      }
      await db.query(`update salon_bookings set status = 'skipped' where id = $1`, [booking.id]);
      await refreshEstimates(booking.booking_date);
      return { status: 200, body: { ok: true } };
    }

    case 'restore': {
      if (!booking) return fail(404, 'Booking not found.');
      if (booking.status !== 'skipped') return fail(409, 'Only skipped customers can be restored.');
      await db.query(`update salon_bookings set status = 'waiting' where id = $1`, [booking.id]);
      await refreshEstimates(booking.booking_date);
      return { status: 200, body: { ok: true } };
    }

    case 'cancel': {
      if (!booking) return fail(404, 'Booking not found.');
      if (booking.status === 'completed' || booking.status === 'cancelled') {
        return fail(409, 'This booking can no longer be cancelled.');
      }
      await db.query(
        `update salon_bookings set status = 'cancelled', cancelled_at = now() where id = $1`,
        [booking.id],
      );
      await refreshEstimates(booking.booking_date);
      return { status: 200, body: { ok: true } };
    }

    case 'reassign': {
      if (!booking) return fail(404, 'Booking not found.');
      if (booking.status !== 'waiting') return fail(409, 'Only waiting customers can be reassigned.');
      const barberId = String(body.barber_id ?? '');
      const barber = await db.query('select * from salon_barbers where id = $1', [barberId]);
      if (!barber.rows[0]) return fail(400, 'Barber not found.');
      if (!barber.rows[0].is_active) return fail(409, 'That barber is inactive.');
      await db.query('update salon_bookings set assigned_barber_id = $2 where id = $1', [
        booking.id,
        barberId,
      ]);
      await refreshEstimates(booking.booking_date);
      return { status: 200, body: { ok: true } };
    }

    case 'swap': {
      const aId = String(body.a_id ?? '');
      const bId = String(body.b_id ?? '');
      const a = aId ? await loadBookingRow(db, aId) : null;
      const b = bId ? await loadBookingRow(db, bId) : null;
      if (!a || !b) return fail(404, 'Booking not found.');
      if (a.booking_date !== b.booking_date) return fail(409, 'Bookings must be on the same day.');
      if (a.status !== 'waiting' || b.status !== 'waiting') {
        return fail(409, 'Only waiting customers can be reordered.');
      }
      const client = await getPool().connect();
      try {
        await client.query('BEGIN');
        await client.query('select pg_advisory_xact_lock(8827, hashtext($1))', [a.booking_date]);
        const tmp = -1 * (Math.max(a.queue_number, b.queue_number) + 1000);
        await client.query('update salon_bookings set queue_number = $2 where id = $1', [a.id, tmp]);
        await client.query('update salon_bookings set queue_number = $2 where id = $1', [
          b.id,
          a.queue_number,
        ]);
        await client.query('update salon_bookings set queue_number = $2 where id = $1', [
          a.id,
          b.queue_number,
        ]);
        await client.query('COMMIT');
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch {
          /* ignore */
        }
        throw err;
      } finally {
        client.release();
      }
      await refreshEstimates(a.booking_date);
      return { status: 200, body: { ok: true } };
    }

    case 'walkin': {
      const res = await createBooking({
        name: body.name,
        phone: body.phone,
        walkIn: true,
        barberId: body.barber_id,
      });
      return res;
    }

    case 'barber_update': {
      const barberId = String(body.barber_id ?? '');
      const cur = await db.query('select * from salon_barbers where id = $1', [barberId]);
      if (!cur.rows[0]) return fail(404, 'Barber not found.');
      const name = body.name !== undefined ? normalizeName(body.name) : cur.rows[0].name;
      const active = body.is_active !== undefined ? Boolean(body.is_active) : cur.rows[0].is_active;
      if (name.length < 1) return fail(400, 'Barber name is required.');
      if (!active) {
        const others = await db.query(
          'select count(*)::int as n from salon_barbers where is_active = true and id <> $1',
          [barberId],
        );
        if (Number(others.rows[0].n) === 0) return fail(409, 'At least one barber must stay active.');
      }
      await db.query('update salon_barbers set name = $2, is_active = $3 where id = $1', [
        barberId,
        name,
        active,
      ]);
      return { status: 200, body: { ok: true } };
    }

    case 'settings': {
      const cur = await getSettings(db);
      let duration = cur.default_service_duration;
      if (body.default_service_duration !== undefined) {
        duration = Number(body.default_service_duration);
        if (!Number.isFinite(duration) || duration < 5 || duration > 240) {
          return fail(400, 'Duration must be between 5 and 240 minutes.');
        }
      }
      const enabled = body.booking_enabled !== undefined ? Boolean(body.booking_enabled) : cur.booking_enabled;
      const closed = body.queue_closed !== undefined ? Boolean(body.queue_closed) : cur.queue_closed;
      await db.query(
        `update salon_settings
            set default_service_duration = $1, booking_enabled = $2, queue_closed = $3
          where id = 1`,
        [Math.round(duration), enabled, closed],
      );
      if (body.default_service_duration !== undefined) {
        const { date } = dhakaNow();
        await refreshEstimates(date);
      }
      return { status: 200, body: { ok: true } };
    }

    default:
      return fail(404, 'Unknown admin action.');
  }
}

/* ------------------------------------------------------------------ */
/* Router                                                              */
/* ------------------------------------------------------------------ */

export async function handle(input: {
  method: string;
  action: string;
  body?: Record<string, any>;
}): Promise<{ status: number; body: any }> {
  const { method, action } = input;
  const body = input.body ?? {};
  const db = getPool();

  try {
    if (action === 'queue' && method === 'GET') {
      return { status: 200, body: await loadQueue(db) };
    }

    if (action === 'admin_queue' && method === 'GET') {
      return { status: 200, body: await loadQueue(db, true) };
    }

    if (action === 'book' && method === 'POST') {
      return await createBooking({ name: body.name, phone: body.phone, slot: body.slot });
    }

    if (action === 'lookup' && method === 'POST') {
      const phone = normalizePhone(body.phone);
      if (phone.length < 10) return fail(400, 'Please enter a valid mobile number.');
      const { date } = dhakaNow();
      const res = await db.query(
        `select b.id from salon_bookings b join salon_customers c on c.id = b.customer_id
          where b.booking_date = $1 and c.phone = $2 and b.status <> 'cancelled'
          order by b.booked_at desc limit 1`,
        [date, phone],
      );
      if (!res.rows[0]) {
        return fail(404, 'No booking found for this number today.', { code: 'NOT_FOUND' });
      }
      const detail = await loadBookingDetail(res.rows[0].id);
      return { status: 200, body: { booking: detail } };
    }

    if (method === 'POST' && body && typeof body === 'object') {
      const adminActions = [
        'start',
        'complete',
        'skip',
        'restore',
        'cancel',
        'reassign',
        'swap',
        'walkin',
        'barber_update',
        'settings',
      ];
      if (adminActions.includes(action)) {
        return await adminAction(action, body);
      }
    }

    return fail(404, 'Not found.');
  } catch (err: any) {
    console.error('api error', action, err);
    return fail(500, err?.message ? String(err.message) : 'Server error.');
  }
}

/* ------------------------------------------------------------------ */
/* Vercel serverless entry                                             */
/* ------------------------------------------------------------------ */

export default async function handler(req: any, res: any) {
  const url = new URL(req.url, 'http://localhost');
  const action = String(url.searchParams.get('action') ?? '');
  let body: Record<string, any> = {};
  try {
    if (req.body && typeof req.body === 'object') body = req.body;
    else if (typeof req.body === 'string' && req.body.trim()) body = JSON.parse(req.body);
  } catch {
    body = {};
  }
  const out = await handle({ method: req.method ?? 'GET', action, body });
  res.status(out.status).json(out.body);
}
