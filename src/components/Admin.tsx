import { useEffect, useMemo, useState } from 'react';
import type { Dispatch, FormEvent, ReactNode, SetStateAction } from 'react';
import QRCode from 'qrcode';
import { ADMIN_PIN } from '../config';
import { api, ApiError } from '../lib/api';
import type { Barber, Booking, QueueState } from '../lib/types';
import { fmtTime, fmtTimeLabel, fmtWait, pad2 } from '../lib/format';
import { statusMeta } from '../lib/status';
import { Overlay } from './BookingFlow';

const SESSION_KEY = 'ofh-admin-unlocked';

interface Props {
  data: QueueState;
  online: boolean;
  onRefresh: () => void;
}

export default function Admin({ data, online, onRefresh }: Props) {
  const [unlocked, setUnlocked] = useState(() => sessionStorage.getItem(SESSION_KEY) === '1');

  if (!unlocked) {
    return <PinGate onUnlock={() => { sessionStorage.setItem(SESSION_KEY, '1'); setUnlocked(true); }} />;
  }

  return (
    <AdminDashboard
      data={data}
      online={online}
      onRefresh={onRefresh}
      onLogout={() => { sessionStorage.removeItem(SESSION_KEY); setUnlocked(false); }}
    />
  );
}

/* ------------------------------------------------------------------ */
/* PIN gate                                                            */
/* ------------------------------------------------------------------ */

function PinGate({ onUnlock }: { onUnlock: () => void }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (pin === ADMIN_PIN) {
      onUnlock();
    } else {
      setError(true);
      setPin('');
    }
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center px-5">
      <div className="card p-6">
        <p className="label">O For Haircut</p>
        <h1 className="mt-2 font-display text-3xl text-cream-50">Admin Access</h1>
        <p className="mt-1 text-sm text-cream-400">Enter the salon PIN to manage the queue.</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <input
            className="input text-center text-2xl tracking-[0.4em]"
            type="password"
            inputMode="numeric"
            autoFocus
            value={pin}
            maxLength={12}
            placeholder="••••"
            onChange={(e) => {
              setPin(e.target.value);
              setError(false);
            }}
          />
          {error && <p className="text-center text-sm text-red-300">Wrong PIN. Try again.</p>}
          <button type="submit" className="btn-primary">
            Unlock Dashboard
          </button>
          <a href="#" className="btn-ghost w-full">
            Back to live queue
          </a>
        </form>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

function AdminDashboard({
  data,
  online,
  onRefresh,
  onLogout,
}: Props & { onLogout: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [confirm, setConfirm] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    tone?: 'green' | 'red';
    run: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  async function act(label: string, fn: () => Promise<unknown>) {
    if (busy) return;
    setBusy(label);
    try {
      await fn();
      onRefresh();
      setToast({ kind: 'ok', text: 'Done' });
    } catch (err) {
      setToast({ kind: 'err', text: err instanceof ApiError ? err.message : 'Action failed' });
    } finally {
      setBusy(null);
    }
  }

  const { bookings, barbers, settings } = data;
  const waiting = bookings.filter((b) => b.status === 'waiting');
  const inService = bookings.filter((b) => b.status === 'in_service');
  const completed = bookings.filter((b) => b.status === 'completed');
  const skipped = bookings.filter((b) => b.status === 'skipped');
  const cancelled = bookings.filter((b) => b.status === 'cancelled');

  const barberById: Record<string, Barber> = {};
  for (const b of barbers) barberById[b.id] = b;
  void barberById;

  return (
    <div className="mx-auto min-h-screen w-full max-w-3xl px-4 pb-20 pt-5 sm:px-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <p className="label">Admin Dashboard</p>
          <h1 className="font-display text-3xl font-semibold tracking-[0.12em] text-cream-50">O FOR HAIRCUT</h1>
        </div>
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${online ? 'bg-emerald-400' : 'bg-red-400'}`} />
          <button onClick={onLogout} className="btn-ghost">
            Logout
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="mt-5 grid grid-cols-4 gap-2">
        <MiniStat label="Waiting" value={data.stats.waiting} />
        <MiniStat label="In chair" value={data.stats.in_service} tone="orange" />
        <MiniStat label="Done" value={data.stats.completed} tone="green" />
        <MiniStat label="Total" value={data.stats.total} />
      </div>

      {(settings.queue_closed || !settings.booking_enabled) && (
        <div className="mt-4 rounded-2xl border border-brass-500/40 bg-brass-500/10 px-4 py-3 text-sm text-brass-400">
          {settings.queue_closed
            ? 'Queue is CLOSED — online booking is disabled.'
            : 'Online booking is PAUSED — walk-ins only.'}
        </div>
      )}

      {/* Controls */}
      <section className="mt-5 grid gap-2 sm:grid-cols-2">
        <button
          className={`rounded-2xl border px-4 py-3.5 text-sm font-medium transition active:scale-[0.99] ${
            settings.booking_enabled
              ? 'border-charcoal-600 bg-charcoal-850 text-cream-100'
              : 'border-brass-500/50 bg-brass-500/15 text-brass-400'
          }`}
          onClick={() =>
            act('booking_enabled', () => api.settings({ booking_enabled: !settings.booking_enabled }))
          }
        >
          {settings.booking_enabled ? 'Pause online booking' : 'Resume online booking'}
        </button>
        <button
          className={`rounded-2xl border px-4 py-3.5 text-sm font-medium transition active:scale-[0.99] ${
            settings.queue_closed
              ? 'border-brass-500/50 bg-brass-500/15 text-brass-400'
              : 'border-charcoal-600 bg-charcoal-850 text-cream-100'
          }`}
          onClick={() => {
            if (settings.queue_closed) {
              act('queue_closed', () => api.settings({ queue_closed: false }));
            } else {
              setConfirm({
                title: 'Close the queue?',
                message: 'New online bookings will stop for today. Existing customers stay in the queue.',
                confirmLabel: 'Close Queue',
                run: async () => {
                  await api.settings({ queue_closed: true });
                  onRefresh();
                },
              });
            }
          }}
        >
          {settings.queue_closed ? 'Reopen queue' : 'Close queue for today'}
        </button>
      </section>

      {/* Add walk-in */}
      <WalkInForm onDone={onRefresh} setToast={setToast} />

      {/* Booking lists */}
      <BookingGroup title="In Service" tone="orange" count={inService.length}>
        {inService.map((b) => (
          <BookingCard key={b.id} booking={b} barbers={barbers} busy={busy} act={act} setConfirm={setConfirm} />
        ))}
      </BookingGroup>

      <BookingGroup title="Waiting" count={waiting.length}>
        {waiting.length === 0 && <Empty text="No one waiting." />}
        {waiting.map((b, i) => (
          <BookingCard
            key={b.id}
            booking={b}
            barbers={barbers}
            busy={busy}
            act={act}
            setConfirm={setConfirm}
            prev={i > 0 ? waiting[i - 1] : undefined}
            next={i < waiting.length - 1 ? waiting[i + 1] : undefined}
          />
        ))}
      </BookingGroup>

      <BookingGroup title="Completed" tone="green" count={completed.length}>
        {completed.length === 0 && <Empty text="Nothing completed yet." />}
        {completed.map((b) => (
          <BookingCard key={b.id} booking={b} barbers={barbers} busy={busy} act={act} setConfirm={setConfirm} />
        ))}
      </BookingGroup>

      <BookingGroup title="Skipped" count={skipped.length}>
        {skipped.map((b) => (
          <BookingCard key={b.id} booking={b} barbers={barbers} busy={busy} act={act} setConfirm={setConfirm} />
        ))}
      </BookingGroup>

      <BookingGroup title="Cancelled" count={cancelled.length}>
        {cancelled.map((b) => (
          <BookingCard key={b.id} booking={b} barbers={barbers} busy={busy} act={act} setConfirm={setConfirm} />
        ))}
      </BookingGroup>

      {/* Barbers */}
      <section className="mt-8">
        <GroupHeading>Barbers</GroupHeading>
        <div className="mt-3 space-y-2.5">
          {barbers.map((b) => (
            <BarberRow key={b.id} barber={b} act={act} busy={busy} />
          ))}
        </div>
      </section>

      {/* Duration */}
      <section className="mt-8">
        <GroupHeading>Haircut Duration</GroupHeading>
        <DurationControl settings={settings} act={act} busy={busy} />
      </section>

      {/* QR */}
      <QrSection barberCount={barbers.length} />

      {/* Confirm dialog */}
      {confirm && (
        <Overlay onClose={() => setConfirm(null)}>
          <h2 className="font-display text-3xl text-cream-50">{confirm.title}</h2>
          <p className="mt-2 text-sm text-cream-400">{confirm.message}</p>
          <div className="mt-6 grid gap-2">
            <button
              className={`inline-flex items-center justify-center rounded-2xl px-6 py-4 text-sm font-semibold uppercase tracking-[0.18em] transition active:scale-[0.99] ${
                confirm.tone === 'red'
                  ? 'bg-red-500/90 text-charcoal-950'
                  : confirm.tone === 'green'
                  ? 'bg-emerald-400 text-charcoal-950'
                  : 'bg-brass-500 text-charcoal-950'
              }`}
              onClick={async () => {
                const run = confirm.run;
                setConfirm(null);
                await run();
                onRefresh();
              }}
            >
              {confirm.confirmLabel}
            </button>
            <button className="btn-ghost w-full" onClick={() => setConfirm(null)}>
              Cancel
            </button>
          </div>
        </Overlay>
      )}

      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full px-5 py-2.5 text-sm shadow-xl ${
            toast.kind === 'ok' ? 'bg-emerald-400 text-charcoal-950' : 'bg-red-400 text-charcoal-950'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Keep TS aware of lookup usage for readability */}
      <span className="hidden">{Object.keys(barberById).length}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pieces                                                              */
/* ------------------------------------------------------------------ */

function MiniStat({ label, value, tone }: { label: string; value: number; tone?: 'orange' | 'green' }) {
  const color = tone === 'orange' ? 'text-orange-300' : tone === 'green' ? 'text-emerald-300' : 'text-cream-50';
  return (
    <div className="rounded-2xl border border-charcoal-700/80 bg-charcoal-850 px-2 py-3 text-center">
      <p className={`font-display text-3xl leading-none ${color}`}>{value}</p>
      <p className="mt-1.5 text-[9px] uppercase tracking-[0.16em] text-cream-500">{label}</p>
    </div>
  );
}

function GroupHeading({ children }: { children: ReactNode }) {
  return <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-cream-400">{children}</h2>;
}

function BookingGroup({
  title,
  count,
  tone,
  children,
}: {
  title: string;
  count: number;
  tone?: 'orange' | 'green';
  children: ReactNode;
}) {
  return (
    <section className="mt-7">
      <div className="flex items-center gap-2">
        <GroupHeading>{title}</GroupHeading>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            tone === 'orange'
              ? 'bg-orange-500/15 text-orange-300'
              : tone === 'green'
              ? 'bg-emerald-500/15 text-emerald-300'
              : 'bg-charcoal-700 text-cream-300'
          }`}
        >
          {count}
        </span>
      </div>
      <div className="mt-3 space-y-2.5">{children}</div>
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-xl border border-dashed border-charcoal-700 px-4 py-4 text-center text-xs text-cream-500">{text}</p>;
}

type Act = (label: string, fn: () => Promise<unknown>) => Promise<void>;
type ConfirmSetter = Dispatch<
  SetStateAction<{
    title: string;
    message: string;
    confirmLabel: string;
    tone?: 'green' | 'red';
    run: () => Promise<void>;
  } | null>
>;

function BookingCard({
  booking: b,
  barbers,
  busy,
  act,
  setConfirm,
  prev,
  next,
}: {
  booking: Booking;
  barbers: Barber[];
  busy: string | null;
  act: Act;
  setConfirm: ConfirmSetter;
  prev?: Booking;
  next?: Booking;
}) {
  const meta = statusMeta[b.status];
  const activeBarbers = barbers.filter((x) => x.is_active);
  return (
    <div className={`card p-4 ${b.status === 'in_service' ? 'border-orange-500/40' : ''}`}>
      <div className="flex items-start gap-3">
        <div className="w-12 shrink-0 text-center">
          <p className="font-display text-3xl leading-none text-cream-50">{pad2(b.queue_number)}</p>
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-cream-50">{b.display_name}</p>
          <p className="mt-0.5 text-xs text-cream-400">
            {b.barber_name}
            {b.status === 'waiting' && b.estimated_start_time ? ` · est. ${fmtTime(b.estimated_start_time)}` : ''}
            {b.status === 'waiting' ? ` · ~${fmtWait(b.wait_minutes)}` : ''}
          </p>
          <div className="mt-1.5 flex items-center gap-2">
            <span className={`pill ${meta.pill}`}>{meta.label}</span>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="mt-3 flex flex-wrap gap-2">
        {b.status === 'waiting' && (
          <>
            <button
              disabled={Boolean(busy)}
              className="rounded-xl bg-brass-500 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-charcoal-950 disabled:opacity-40"
              onClick={() => act('start', () => api.start(b.id))}
            >
              Start Service
            </button>
            <button
              disabled={Boolean(busy)}
              className="btn-ghost"
              onClick={() =>
                setConfirm({
                  title: `Skip queue #${pad2(b.queue_number)}?`,
                  message: `${b.display_name} will be moved to skipped. You can restore them later.`,
                  confirmLabel: 'Skip Customer',
                  run: async () => {
                    await api.skip(b.id);
                  },
                })
              }
            >
              Skip
            </button>
            <button
              disabled={Boolean(busy)}
              className="btn-ghost"
              onClick={() =>
                setConfirm({
                  title: `Cancel queue #${pad2(b.queue_number)}?`,
                  message: `${b.display_name}'s booking will be cancelled.`,
                  confirmLabel: 'Cancel Booking',
                  tone: 'red',
                  run: async () => {
                    await api.cancel(b.id);
                  },
                })
              }
            >
              Cancel
            </button>
            {prev && (
              <button
                disabled={Boolean(busy)}
                className="btn-ghost"
                title={`Swap with #${pad2(prev.queue_number)}`}
                onClick={() => act('swap', () => api.swap(b.id, prev.id))}
              >
                ↑ Move up
              </button>
            )}
            {next && (
              <button
                disabled={Boolean(busy)}
                className="btn-ghost"
                title={`Swap with #${pad2(next.queue_number)}`}
                onClick={() => act('swap', () => api.swap(b.id, next.id))}
              >
                ↓ Move down
              </button>
            )}
            <select
              className="rounded-xl border border-charcoal-600 bg-charcoal-900 px-3 py-2.5 text-xs text-cream-200"
              defaultValue=""
              onChange={(e) => {
                if (!e.target.value) return;
                act('reassign', () => api.reassign(b.id, e.target.value));
                e.target.value = '';
              }}
            >
              <option value="">Reassign barber…</option>
              {activeBarbers.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </>
        )}

        {b.status === 'in_service' && (
          <>
            <button
              disabled={Boolean(busy)}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-400 px-5 py-3 text-sm font-bold uppercase tracking-[0.14em] text-charcoal-950 disabled:opacity-40"
              onClick={() =>
                setConfirm({
                  title: `Complete queue #${pad2(b.queue_number)}?`,
                  message: `${b.display_name} is done with ${b.barber_name}. This frees the barber for the next customer.`,
                  confirmLabel: 'Complete Service',
                  tone: 'green',
                  run: async () => {
                    await api.complete(b.id);
                  },
                })
              }
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="3">
                <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Complete
            </button>
            <button
              disabled={Boolean(busy)}
              className="btn-ghost"
              onClick={() =>
                setConfirm({
                  title: `Skip queue #${pad2(b.queue_number)}?`,
                  message: `${b.display_name} will be moved to skipped.`,
                  confirmLabel: 'Skip Customer',
                  run: async () => {
                    await api.skip(b.id);
                  },
                })
              }
            >
              Skip
            </button>
          </>
        )}

        {b.status === 'skipped' && (
          <>
            <button
              disabled={Boolean(busy)}
              className="rounded-xl bg-brass-500 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-charcoal-950 disabled:opacity-40"
              onClick={() => act('restore', () => api.restore(b.id))}
            >
              Restore to Queue
            </button>
            <button
              disabled={Boolean(busy)}
              className="btn-ghost"
              onClick={() =>
                setConfirm({
                  title: `Cancel queue #${pad2(b.queue_number)}?`,
                  message: `${b.display_name}'s booking will be cancelled.`,
                  confirmLabel: 'Cancel Booking',
                  tone: 'red',
                  run: async () => {
                    await api.cancel(b.id);
                  },
                })
              }
            >
              Cancel
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function WalkInForm({
  onDone,
  setToast,
}: {
  onDone: () => void;
  setToast: (t: { kind: 'ok' | 'err'; text: string } | null) => void;
}) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (name.trim().length < 2) {
      setToast({ kind: 'err', text: 'Enter the customer name.' });
      return;
    }
    setBusy(true);
    try {
      const res = await api.walkin(name.trim(), phone.replace(/\D/g, '') || undefined);
      setName('');
      setPhone('');
      onDone();
      setToast({ kind: 'ok', text: `Walk-in added — queue #${pad2(res.booking.queue_number)}` });
    } catch (err) {
      setToast({ kind: 'err', text: err instanceof ApiError ? err.message : 'Could not add walk-in' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-5">
      <GroupHeading>Add Walk-in</GroupHeading>
      <form onSubmit={submit} className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          className="input sm:flex-1"
          placeholder="Customer name"
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          className="input sm:w-44"
          placeholder="Mobile (optional)"
          type="tel"
          inputMode="numeric"
          value={phone}
          maxLength={15}
          onChange={(e) => setPhone(e.target.value)}
        />
        <button
          type="submit"
          disabled={busy}
          className="rounded-xl bg-brass-500 px-5 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-charcoal-950 disabled:opacity-40"
        >
          {busy ? 'Adding…' : 'Add'}
        </button>
      </form>
    </section>
  );
}

function BarberRow({ barber, act, busy }: { barber: Barber; act: Act; busy: string | null }) {
  const [name, setName] = useState(barber.name);
  useEffect(() => setName(barber.name), [barber.name]);
  const dirty = name.trim() !== barber.name;

  return (
    <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <div className="flex flex-1 items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-charcoal-700 font-display text-lg text-brass-400">
          {barber.name.slice(0, 1).toUpperCase()}
        </div>
        <input
          className="input py-2.5"
          value={name}
          maxLength={30}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => {
            if (dirty && name.trim()) act('barber_rename', () => api.barberUpdate(barber.id, { name: name.trim() }));
          }}
        />
      </div>
      <div className="flex items-center gap-2">
        <span className="text-[11px] text-cream-500">
          {barber.workload_minutes} min load · {barber.waiting} waiting
        </span>
        <button
          disabled={Boolean(busy)}
          className={`rounded-xl px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] transition ${
            barber.is_active
              ? 'bg-emerald-500/15 text-emerald-300'
              : 'bg-charcoal-700 text-cream-500'
          }`}
          onClick={() => act('barber_toggle', () => api.barberUpdate(barber.id, { is_active: !barber.is_active }))}
        >
          {barber.is_active ? 'Active' : 'Inactive'}
        </button>
      </div>
    </div>
  );
}

function DurationControl({
  settings,
  act,
  busy,
}: {
  settings: QueueState['settings'];
  act: Act;
  busy: string | null;
}) {
  const current = settings.default_service_duration;
  const [custom, setCustom] = useState(String(current));
  const presets = [30, 45];

  return (
    <div className="card mt-3 p-4">
      <div className="flex flex-wrap gap-2">
        {presets.map((p) => (
          <button
            key={p}
            disabled={Boolean(busy)}
            className={`rounded-xl px-5 py-3 text-sm font-semibold transition ${
              current === p ? 'bg-brass-500 text-charcoal-950' : 'border border-charcoal-600 text-cream-200'
            }`}
            onClick={() => act('duration', () => api.settings({ default_service_duration: p }))}
          >
            {p} min
          </button>
        ))}
        <div className="flex flex-1 items-center gap-2">
          <input
            className="input w-24 py-2.5 text-center"
            inputMode="numeric"
            value={custom}
            onChange={(e) => setCustom(e.target.value.replace(/\D/g, '').slice(0, 3))}
            placeholder="min"
          />
          <button
            disabled={Boolean(busy)}
            className="btn-ghost"
            onClick={() => {
              const n = Number(custom);
              if (!n) return;
              act('duration', () => api.settings({ default_service_duration: n }));
            }}
          >
            Set custom
          </button>
        </div>
      </div>
      <p className="mt-3 text-xs text-cream-500">
        Current: <span className="text-cream-200">{current} minutes</span> per haircut. Used to estimate wait times and
        to balance customers across barbers.
      </p>
    </div>
  );
}

function QrSection({ barberCount }: { barberCount: number }) {
  const url = useMemo(() => window.location.origin + '/', []);
  const [img, setImg] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(url, {
      width: 720,
      margin: 2,
      color: { dark: '#0f0f0e', light: '#f4efe4' },
    }).then((d) => {
      if (alive) setImg(d);
    });
    return () => {
      alive = false;
    };
  }, [url]);

  function printQr() {
    if (!img) return;
    const w = window.open('', '_blank', 'width=520,height=720');
    if (!w) return;
    w.document.write(`<!doctype html><html><head><title>O For Haircut — Queue QR</title>
      <style>
        body{margin:0;font-family:Georgia,serif;background:#fff;color:#111;display:flex;align-items:center;justify-content:center;min-height:100vh}
        .wrap{text-align:center;padding:40px}
        h1{font-size:30px;letter-spacing:.18em;margin:0 0 6px}
        p{font-family:Arial,sans-serif;font-size:14px;color:#444;margin:4px 0 18px}
        img{width:320px;height:320px}
      </style></head><body><div class="wrap">
      <h1>O FOR HAIRCUT</h1><p>Scan to check the live queue &amp; book your spot</p>
      <img src="${img}" onload="setTimeout(()=>window.print(),300)" />
      </div></body></html>`);
    w.document.close();
  }

  return (
    <section className="mt-8">
      <GroupHeading>QR Code</GroupHeading>
      <div className="card mt-3 flex flex-col items-center gap-4 p-5 sm:flex-row sm:items-start">
        <div className="rounded-2xl bg-cream-100 p-3">
          {img ? (
            <img src={img} alt="Queue QR code" className="h-40 w-40" />
          ) : (
            <div className="h-40 w-40 animate-pulse rounded-lg bg-cream-300" />
          )}
        </div>
        <div className="flex-1 text-center sm:text-left">
          <p className="text-sm text-cream-200">Customers scan this to open the live queue.</p>
          <p className="mt-1 break-all text-xs text-cream-500">{url}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
            {img && (
              <a
                href={img}
                download="o-for-haircut-queue-qr.png"
                className="rounded-xl bg-brass-500 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-charcoal-950"
              >
                Download PNG
              </a>
            )}
            <button onClick={printQr} disabled={!img} className="btn-ghost">
              Print QR
            </button>
          </div>
          <p className="mt-3 text-[11px] text-cream-500">Tip: print and tape it to the front door or mirror. {barberCount} barbers active.</p>
        </div>
      </div>
    </section>
  );
}
