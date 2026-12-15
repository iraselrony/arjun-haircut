import { useEffect, useMemo, useState } from 'react';
import type { Dispatch, FormEvent, ReactNode, SetStateAction } from 'react';
import QRCode from 'qrcode';
import { ADMIN_PIN } from '../config';
import { api, ApiError } from '../lib/api';
import type { Barber, Booking, QueueState } from '../lib/types';
import { fmtQueue, fmtTime, fmtTimeLabel, fmtWait } from '../lib/format';
import { useI18n } from '../lib/i18n';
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
    return (
      <PinGate
        onUnlock={() => {
          sessionStorage.setItem(SESSION_KEY, '1');
          setUnlocked(true);
        }}
      />
    );
  }

  return (
    <AdminDashboard
      data={data}
      online={online}
      onRefresh={onRefresh}
      onLogout={() => {
        sessionStorage.removeItem(SESSION_KEY);
        setUnlocked(false);
      }}
    />
  );
}

/* ------------------------------------------------------------------ */
/* PIN gate                                                            */
/* ------------------------------------------------------------------ */

function PinGate({ onUnlock }: { onUnlock: () => void }) {
  const { t, lang } = useI18n();
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (pin === ADMIN_PIN) onUnlock();
    else {
      setError(true);
      setPin('');
    }
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center px-5">
      <div className="card p-6">
        <p className="label">{t('brand')}</p>
        <h1 className="mt-2 font-display text-3xl text-cream-50">{t('adminAccessTitle')}</h1>
        <p className="mt-1 text-sm text-cream-400">{t('adminAccessSub')}</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <input
            className="input num text-center text-2xl tracking-[0.4em]"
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
          {error && <p className="text-center text-sm text-red-300">{t('pinWrong')}</p>}
          <button type="submit" className="btn-primary">
            {t('unlock')}
          </button>
          <a href="#" className="btn-ghost w-full">
            {t('backToLive')} {lang === 'bn' ? '' : ''}
          </a>
        </form>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

type ConfirmState = {
  title: string;
  message: string;
  confirmLabel: string;
  tone?: 'green' | 'red';
  run: () => Promise<void>;
} | null;

function AdminDashboard({ data, online, onRefresh, onLogout }: Props & { onLogout: () => void }) {
  const { t, n, lang } = useI18n();
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  async function act(label: string, fn: () => Promise<unknown>) {
    if (busy) return;
    setBusy(label);
    try {
      await fn();
      onRefresh();
      setToast({ kind: 'ok', text: t('toastDone') });
    } catch (err) {
      setToast({ kind: 'err', text: err instanceof ApiError ? err.message : t('toastFail') });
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

  return (
    <div className="mx-auto min-h-screen w-full max-w-3xl px-4 pb-20 pt-5 sm:px-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <p className="label">{t('dashboard')}</p>
          <h1 className="font-display text-3xl font-semibold tracking-[0.12em] text-cream-50">{t('brand')}</h1>
        </div>
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${online ? 'bg-emerald-400' : 'bg-red-400'}`} />
          <button onClick={onLogout} className="btn-ghost">
            {t('logout')}
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="mt-5 grid grid-cols-4 gap-2">
        <MiniStat label={t('statWaitingShort')} value={n(data.stats.waiting)} />
        <MiniStat label={t('statInChair')} value={n(data.stats.in_service)} tone="orange" />
        <MiniStat label={t('statDone')} value={n(data.stats.completed)} tone="green" />
        <MiniStat label={t('statTotal')} value={n(data.stats.total)} />
      </div>

      {(settings.queue_closed || !settings.booking_enabled) && (
        <div className="mt-4 rounded-2xl border border-brass-500/40 bg-brass-500/10 px-4 py-3 text-sm text-brass-400">
          {settings.queue_closed ? t('closedBanner') : t('pausedBanner')}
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
          onClick={() => act('booking_enabled', () => api.settings({ booking_enabled: !settings.booking_enabled }))}
        >
          {settings.booking_enabled ? t('pauseBooking') : t('resumeBooking')}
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
                title: t('confirmCloseTitle'),
                message: t('confirmCloseMsg'),
                confirmLabel: t('confirmCloseBtn'),
                run: async () => {
                  await api.settings({ queue_closed: true });
                },
              });
            }
          }}
        >
          {settings.queue_closed ? t('reopenQueue') : t('closeQueue')}
        </button>
      </section>

      {/* Add walk-in */}
      <WalkInForm onDone={onRefresh} setToast={setToast} barbers={barbers} />

      {/* Booking lists */}
      <BookingGroup title={t('groupInService')} tone="orange" count={inService.length}>
        {inService.map((b) => (
          <BookingCard key={b.id} booking={b} barbers={barbers} busy={busy} act={act} setConfirm={setConfirm} />
        ))}
      </BookingGroup>

      <BookingGroup title={t('groupWaiting')} count={waiting.length}>
        {waiting.length === 0 && <Empty text={t('noWaiting')} />}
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

      <BookingGroup title={t('groupCompleted')} tone="green" count={completed.length}>
        {completed.length === 0 && <Empty text={t('noCompleted')} />}
        {completed.map((b) => (
          <BookingCard key={b.id} booking={b} barbers={barbers} busy={busy} act={act} setConfirm={setConfirm} />
        ))}
      </BookingGroup>

      <BookingGroup title={t('groupSkipped')} count={skipped.length}>
        {skipped.map((b) => (
          <BookingCard key={b.id} booking={b} barbers={barbers} busy={busy} act={act} setConfirm={setConfirm} />
        ))}
      </BookingGroup>

      <BookingGroup title={t('groupCancelled')} count={cancelled.length}>
        {cancelled.map((b) => (
          <BookingCard key={b.id} booking={b} barbers={barbers} busy={busy} act={act} setConfirm={setConfirm} />
        ))}
      </BookingGroup>

      {/* Barbers */}
      <section className="mt-8">
        <GroupHeading>{t('barbersTitle')}</GroupHeading>
        <div className="mt-3 space-y-2.5">
          {barbers.map((b) => (
            <BarberRow key={b.id} barber={b} act={act} busy={busy} />
          ))}
        </div>
      </section>

      {/* Duration */}
      <section className="mt-8">
        <GroupHeading>{t('durationTitle')}</GroupHeading>
        <DurationControl settings={settings} act={act} busy={busy} />
      </section>

      {/* QR */}
      <QrSection />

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
              {t('pinCancelBtn')}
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
      {lang === 'bn' ? null : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pieces                                                              */
/* ------------------------------------------------------------------ */

function MiniStat({ label, value, tone }: { label: string; value: string; tone?: 'orange' | 'green' }) {
  const color = tone === 'orange' ? 'text-orange-300' : tone === 'green' ? 'text-emerald-300' : 'text-cream-50';
  return (
    <div className="rounded-2xl border border-charcoal-700/80 bg-charcoal-850 px-2 py-3 text-center">
      <p className={`num text-3xl font-semibold leading-none ${color}`}>{value}</p>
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
  const { n } = useI18n();
  return (
    <section className="mt-7">
      <div className="flex items-center gap-2">
        <GroupHeading>{title}</GroupHeading>
        <span
          className={`num rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            tone === 'orange'
              ? 'bg-orange-500/15 text-orange-300'
              : tone === 'green'
              ? 'bg-emerald-500/15 text-emerald-300'
              : 'bg-charcoal-700 text-cream-300'
          }`}
        >
          {n(count)}
        </span>
      </div>
      <div className="mt-3 space-y-2.5">{children}</div>
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <p className="rounded-xl border border-dashed border-charcoal-700 px-4 py-4 text-center text-xs text-cream-500">
      {text}
    </p>
  );
}

type Act = (label: string, fn: () => Promise<unknown>) => Promise<void>;
type ConfirmSetter = Dispatch<SetStateAction<ConfirmState>>;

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
  const { t, lang } = useI18n();
  const meta = statusMeta[b.status];
  const activeBarbers = barbers.filter((x) => x.is_active);
  const qLabel = fmtQueue(b.queue_number, lang);

  return (
    <div className={`card p-4 ${b.status === 'in_service' ? 'border-orange-500/40' : ''}`}>
      <div className="flex items-start gap-3">
        <div className="w-12 shrink-0 text-center">
          <p className="num text-3xl font-semibold leading-none text-cream-50">{qLabel}</p>
        </div>
        <div className="min-w-0 flex-1">
          <p className="break-words font-medium leading-snug text-cream-50">{b.display_name}</p>
          <p className="mt-0.5 text-xs text-cream-400">
            {b.barber_name}
            {b.status === 'waiting' && b.estimated_start_time ? ` · ${t('est')} ${fmtTime(b.estimated_start_time, lang)}` : ''}
            {b.status === 'waiting' ? ` · ~${fmtWait(b.wait_minutes, lang)}` : ''}
          </p>
          {b.phone ? (
            <a
              href={`tel:${b.phone}`}
              className="num mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-brass-400 underline-offset-4 hover:underline"
              title={b.phone}
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2Z" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {b.phone}
            </a>
          ) : null}
          <div className="mt-1.5 flex items-center gap-2">
            <span className={`pill ${meta.pill}`}>{t(meta.labelKey)}</span>
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {b.status === 'waiting' && (
          <>
            <button
              disabled={Boolean(busy)}
              className="rounded-xl bg-brass-500 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-charcoal-950 disabled:opacity-40"
              onClick={() => act('start', () => api.start(b.id))}
            >
              {t('startService')}
            </button>
            <button
              disabled={Boolean(busy)}
              className="btn-ghost"
              onClick={() =>
                setConfirm({
                  title: t('confirmSkipTitle', { q: qLabel }),
                  message: t('confirmSkipMsg', { name: b.display_name }),
                  confirmLabel: t('confirmSkipBtn'),
                  run: async () => {
                    await api.skip(b.id);
                  },
                })
              }
            >
              {t('skipBtn')}
            </button>
            <button
              disabled={Boolean(busy)}
              className="btn-ghost"
              onClick={() =>
                setConfirm({
                  title: t('confirmCancelTitle', { q: qLabel }),
                  message: t('confirmCancelMsg', { name: b.display_name }),
                  confirmLabel: t('confirmCancelBtn'),
                  tone: 'red',
                  run: async () => {
                    await api.cancel(b.id);
                  },
                })
              }
            >
              {t('cancelBtn')}
            </button>
            {prev && (
              <button
                disabled={Boolean(busy)}
                className="btn-ghost"
                onClick={() => act('swap', () => api.swap(b.id, prev.id))}
              >
                ↑ {t('moveUp')}
              </button>
            )}
            {next && (
              <button
                disabled={Boolean(busy)}
                className="btn-ghost"
                onClick={() => act('swap', () => api.swap(b.id, next.id))}
              >
                ↓ {t('moveDown')}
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
              <option value="">{t('reassign')}</option>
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
                  title: t('confirmCompleteTitle', { q: qLabel }),
                  message: t('confirmCompleteMsg', { name: b.display_name, barber: b.barber_name }),
                  confirmLabel: t('confirmCompleteBtn'),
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
              {t('completeBtn')}
            </button>
            <button
              disabled={Boolean(busy)}
              className="btn-ghost"
              onClick={() =>
                setConfirm({
                  title: t('confirmSkipTitle', { q: qLabel }),
                  message: t('confirmSkipMsg', { name: b.display_name }),
                  confirmLabel: t('confirmSkipBtn'),
                  run: async () => {
                    await api.skip(b.id);
                  },
                })
              }
            >
              {t('skipBtn')}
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
              {t('restore')}
            </button>
            <button
              disabled={Boolean(busy)}
              className="btn-ghost"
              onClick={() =>
                setConfirm({
                  title: t('confirmCancelTitle', { q: qLabel }),
                  message: t('confirmCancelMsg', { name: b.display_name }),
                  confirmLabel: t('confirmCancelBtn'),
                  tone: 'red',
                  run: async () => {
                    await api.cancel(b.id);
                  },
                })
              }
            >
              {t('cancelBtn')}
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
  barbers,
}: {
  onDone: () => void;
  setToast: (t: { kind: 'ok' | 'err'; text: string } | null) => void;
  barbers: Barber[];
}) {
  const { t, lang } = useI18n();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [barberId, setBarberId] = useState('');
  const [busy, setBusy] = useState(false);
  const activeBarbers = barbers.filter((b) => b.is_active);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (name.trim().length < 2) {
      setToast({ kind: 'err', text: t('errName') });
      return;
    }
    setBusy(true);
    try {
      const res = await api.walkin(name.trim(), phone.replace(/\D/g, '') || undefined, barberId || undefined);
      setName('');
      setPhone('');
      setBarberId('');
      onDone();
      setToast({ kind: 'ok', text: t('walkInAdded', { q: fmtQueue(res.booking.queue_number, lang) }) });
    } catch (err) {
      setToast({ kind: 'err', text: err instanceof ApiError ? err.message : t('toastFail') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-5">
      <GroupHeading>{t('addWalkin')}</GroupHeading>
      <form onSubmit={submit} className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          className="input sm:flex-1"
          placeholder={t('walkinNamePH')}
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          className="input num sm:w-40"
          placeholder={t('walkinPhonePH')}
          type="tel"
          inputMode="numeric"
          value={phone}
          maxLength={15}
          onChange={(e) => setPhone(e.target.value)}
        />
        <select
          className="rounded-xl border border-charcoal-600 bg-charcoal-900 px-3 py-3.5 text-sm text-cream-200"
          value={barberId}
          aria-label={t('walkinBarber')}
          onChange={(e) => setBarberId(e.target.value)}
        >
          <option value="">{t('walkinBarberAuto')}</option>
          {activeBarbers.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={busy}
          className="rounded-xl bg-brass-500 px-5 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-charcoal-950 disabled:opacity-40"
        >
          {busy ? t('adding') : t('addBtn')}
        </button>
      </form>
    </section>
  );
}

function BarberRow({ barber, act, busy }: { barber: Barber; act: Act; busy: string | null }) {
  const { t, n } = useI18n();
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
          {t('barberLoad', { w: n(barber.workload_minutes), c: n(barber.waiting) })}
        </span>
        <button
          disabled={Boolean(busy)}
          className={`rounded-xl px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] transition ${
            barber.is_active ? 'bg-emerald-500/15 text-emerald-300' : 'bg-charcoal-700 text-cream-500'
          }`}
          onClick={() => act('barber_toggle', () => api.barberUpdate(barber.id, { is_active: !barber.is_active }))}
        >
          {barber.is_active ? t('activeLabel') : t('inactiveLabel')}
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
  const { t, n } = useI18n();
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
            className={`num rounded-xl px-5 py-3 text-sm font-semibold transition ${
              current === p ? 'bg-brass-500 text-charcoal-950' : 'border border-charcoal-600 text-cream-200'
            }`}
            onClick={() => act('duration', () => api.settings({ default_service_duration: p }))}
          >
            {n(p)} {t('minUnit')}
          </button>
        ))}
        <div className="flex flex-1 items-center gap-2">
          <input
            className="input num w-24 py-2.5 text-center"
            inputMode="numeric"
            value={custom}
            onChange={(e) => setCustom(e.target.value.replace(/\D/g, '').slice(0, 3))}
            placeholder={t('minUnit')}
          />
          <button
            disabled={Boolean(busy)}
            className="btn-ghost"
            onClick={() => {
              const value = Number(custom);
              if (!value) return;
              act('duration', () => api.settings({ default_service_duration: value }));
            }}
          >
            {t('setCustom')}
          </button>
        </div>
      </div>
      <p className="mt-3 text-xs text-cream-500">{t('durationHint', { d: n(current) })}</p>
    </div>
  );
}

function QrSection() {
  const { t } = useI18n();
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
    w.document.write(`<!doctype html><html><head><title>${t('brand')} — ${t('qrTitle')}</title>
      <style>
        body{margin:0;font-family:Georgia,serif;background:#fff;color:#111;display:flex;align-items:center;justify-content:center;min-height:100vh}
        .wrap{text-align:center;padding:40px}
        h1{font-size:30px;letter-spacing:.14em;margin:0 0 6px}
        p{font-family:Arial,sans-serif;font-size:14px;color:#444;margin:4px 0 18px}
        img{width:320px;height:320px}
      </style></head><body><div class="wrap">
      <h1>${t('brand')}</h1><p>${t('qrHint')}</p>
      <img src="${img}" onload="setTimeout(()=>window.print(),300)" />
      </div></body></html>`);
    w.document.close();
  }

  return (
    <section className="mt-8">
      <GroupHeading>{t('qrTitle')}</GroupHeading>
      <div className="card mt-3 flex flex-col items-center gap-4 p-5 sm:flex-row sm:items-start">
        <div className="rounded-2xl bg-cream-100 p-3">
          {img ? (
            <img src={img} alt="Queue QR code" className="h-40 w-40" />
          ) : (
            <div className="h-40 w-40 animate-pulse rounded-lg bg-cream-300" />
          )}
        </div>
        <div className="flex-1 text-center sm:text-left">
          <p className="text-sm text-cream-200">{t('qrHint')}</p>
          <p className="num mt-1 break-all text-xs text-cream-500">{url}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
            {img && (
              <a
                href={img}
                download="arjun-haircut-queue-qr.png"
                className="rounded-xl bg-brass-500 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-charcoal-950"
              >
                {t('downloadPng')}
              </a>
            )}
            <button onClick={printQr} disabled={!img} className="btn-ghost">
              {t('printQr')}
            </button>
          </div>
          <p className="mt-3 text-[11px] text-cream-500">{t('qrTip')}</p>
        </div>
      </div>
    </section>
  );
}

/* keep fmtTimeLabel imported for future use without TS noise */
void fmtTimeLabel;
