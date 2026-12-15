import { useState } from 'react';
import type { ReactNode } from 'react';
import { api } from '../lib/api';
import type { Booking, QueueState } from '../lib/types';
import { fmtDateLong, fmtQueue, fmtTime, fmtTimeLabel } from '../lib/format';
import { useI18n, LanguageSwitcher } from '../lib/i18n';
import { statusMeta } from '../lib/status';
import { BookingFlow, LookupModal } from './BookingFlow';
import { PinPrompt } from './PinPrompt';

interface Props {
  data: QueueState;
  online: boolean;
  onRefresh: () => void;
}

export default function PublicHome({ data, online, onRefresh }: Props) {
  const { t, n, lang } = useI18n();
  const [modal, setModal] = useState<'book' | 'lookup' | null>(null);
  const [pinAction, setPinAction] = useState<{ kind: 'complete' | 'cancel'; booking: Booking } | null>(null);

  const { settings, stats, bookings } = data;
  const nowServing = bookings.filter((b) => b.status === 'in_service');

  async function runPinAction() {
    if (!pinAction) return;
    const { kind, booking } = pinAction;
    if (kind === 'complete') await api.complete(booking.id);
    else await api.cancel(booking.id);
    setPinAction(null);
    onRefresh();
  }

  return (
    <div className="mx-auto min-h-screen w-full max-w-2xl px-4 pb-16 pt-6 sm:px-6">
      {/* Top status row */}
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.2em] text-emerald-300">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          </span>
          {online ? t('liveQueue') : t('reconnecting')}
        </span>
        <div className="flex items-center gap-2">
          <span
            className={`text-[10px] font-medium uppercase tracking-[0.16em] ${
              data.salon_open && data.booking_allowed ? 'text-brass-400' : 'text-cream-500'
            }`}
          >
            {data.salon_open ? (data.booking_allowed ? t('bookingOpen') : t('salonOpen')) : t('salonClosed')}
          </span>
          <LanguageSwitcher />
        </div>
      </div>

      {/* Brand */}
      <header className="pb-7 pt-8 text-center">
        <h1 className="font-display text-4xl font-semibold leading-tight tracking-[0.18em] text-cream-50 sm:text-5xl">
          {t('brand')}
        </h1>
        <div className="mx-auto mt-3 flex items-center justify-center gap-3">
          <span className="h-px w-8 bg-brass-500/60" />
          <span className="label text-brass-400">{t('tagline')}</span>
          <span className="h-px w-8 bg-brass-500/60" />
        </div>
        <p className="mt-4 text-sm text-cream-300">{fmtDateLong(data.business_date, lang)}</p>
        <p className="mt-1 text-xs text-cream-500">
          {t('hoursLine', {
            open: fmtTimeLabel(settings.opening_time, lang),
            close: fmtTimeLabel(settings.closing_time, lang),
            book: fmtTimeLabel(settings.booking_start_time, lang),
          })}
        </p>
      </header>

      {/* Stats */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label={t('statsWaiting')} value={n(stats.waiting)} />
        <Stat label={t('statsInService')} value={n(stats.in_service)} accent="orange" />
        <Stat label={t('statsCompleted')} value={n(stats.completed)} accent="green" />
        <Stat label={t('statsTotal')} value={n(stats.total)} />
      </section>

      {/* CTA */}
      <section className="mt-6 space-y-3">
        {data.booking_allowed ? (
          <button onClick={() => setModal('book')} className="btn-primary">
            {t('bookYourQueue')}
          </button>
        ) : (
          <div className="card px-5 py-4 text-center">
            <p className="text-sm text-cream-300">{data.booking_block_reason ?? t('bookingClosed')}</p>
            <p className="mt-1 text-xs text-cream-500">{t('watchLive')}</p>
          </div>
        )}
        <button onClick={() => setModal('lookup')} className="btn-ghost w-full">
          {t('checkStatus')}
        </button>
      </section>

      {/* Now serving */}
      {nowServing.length > 0 && (
        <section className="mt-8">
          <SectionTitle>{t('inChairNow')}</SectionTitle>
          <div className="mt-3 space-y-3">
            {nowServing.map((b) => (
              <div key={b.id} className="card border-orange-500/40 bg-orange-500/[0.06] p-4">
                <div className="flex items-center gap-4">
                  <div className="w-14 text-center">
                    <p className="num text-4xl font-semibold leading-none text-orange-300">
                      {fmtQueue(b.queue_number, lang)}
                    </p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-medium leading-snug text-cream-50">{b.display_name}</p>
                    <p className="mt-0.5 text-xs text-cream-400">
                      {b.barber_name} · {t('started')} {fmtTime(b.estimated_start_time, lang)}
                    </p>
                  </div>
                  <span className="pill bg-orange-500/15 text-orange-300">{t('stInService')}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Live queue */}
      <section className="mt-8">
        <div className="flex items-baseline justify-between">
          <SectionTitle>{t('liveQueueTitle')}</SectionTitle>
          <span className="text-[11px] text-cream-500">{t('updatesAuto')}</span>
        </div>

        {bookings.length === 0 ? (
          <div className="card mt-3 px-6 py-10 text-center">
            <p className="font-display text-2xl text-cream-100">{t('emptyQueueTitle')}</p>
            <p className="mt-1 text-sm text-cream-400">{t('emptyQueueBody')}</p>
          </div>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {bookings.map((b) => (
              <QueueCard
                key={b.id}
                booking={b}
                onComplete={() => setPinAction({ kind: 'complete', booking: b })}
                onCancel={() => setPinAction({ kind: 'cancel', booking: b })}
              />
            ))}
          </ul>
        )}
      </section>

      {/* Footer */}
      <footer className="mt-14 flex flex-col items-center gap-3 pb-4 text-center">
        <p className="text-[11px] text-cream-500">{t('walkinsNote')}</p>
        <button
          onClick={() => {
            window.location.hash = '#admin';
          }}
          className="text-[10px] uppercase tracking-[0.22em] text-cream-500/60 underline-offset-4 transition hover:text-cream-300"
        >
          {t('adminAccess')}
        </button>
      </footer>

      {modal === 'book' && <BookingFlow onClose={() => setModal(null)} onBooked={() => onRefresh()} />}
      {modal === 'lookup' && <LookupModal onClose={() => setModal(null)} />}

      {pinAction && (
        <PinPrompt
          title={
            pinAction.kind === 'complete'
              ? t('completePinTitle', { q: fmtQueue(pinAction.booking.queue_number, lang) })
              : t('cancelPinTitle', { q: fmtQueue(pinAction.booking.queue_number, lang) })
          }
          sub={
            pinAction.kind === 'complete'
              ? t('completePinSub', { name: pinAction.booking.display_name, barber: pinAction.booking.barber_name })
              : t('cancelPinSub', { name: pinAction.booking.display_name })
          }
          onCancel={() => setPinAction(null)}
          onSuccess={runPinAction}
        />
      )}
    </div>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-cream-400">{children}</h2>;
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: 'orange' | 'green' }) {
  const tone =
    accent === 'orange' ? 'text-orange-300' : accent === 'green' ? 'text-emerald-300' : 'text-cream-50';
  return (
    <div className="card px-4 py-4 text-center">
      <p className={`num text-4xl font-semibold leading-none ${tone}`}>{value}</p>
      <p className="label mt-2">{label}</p>
    </div>
  );
}

function QueueCard({
  booking: b,
  onComplete,
  onCancel,
}: {
  booking: Booking;
  onComplete: () => void;
  onCancel: () => void;
}) {
  const { t, lang } = useI18n();
  const meta = statusMeta[b.status];
  const active = b.status === 'waiting' || b.status === 'in_service';
  return (
    <li
      className={`card p-4 transition ${meta.faded ? 'opacity-45' : ''} ${
        b.status === 'in_service' ? 'border-orange-500/40' : ''
      } ${b.status === 'completed' ? 'border-emerald-500/25' : ''}`}
    >
      <div className="flex items-center gap-4">
        <div className="w-14 shrink-0 text-center">
          <p
            className={`num text-4xl font-semibold leading-none ${
              b.status === 'completed'
                ? 'text-emerald-300'
                : b.status === 'in_service'
                ? 'text-orange-300'
                : 'text-cream-100'
            }`}
          >
            {fmtQueue(b.queue_number, lang)}
          </p>
          <p className="mt-1 text-[9px] uppercase tracking-[0.18em] text-cream-500">{t('queueShort')}</p>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="break-words font-medium leading-snug text-cream-50">{b.display_name}</p>
            {b.status === 'completed' && (
              <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-emerald-400" fill="none" stroke="currentColor" strokeWidth="3">
                <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </div>
          <p className="mt-0.5 text-xs text-cream-400">{b.barber_name}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className={`pill ${meta.pill}`}>{t(meta.labelKey)}</span>
            {b.status === 'waiting' && (
              <span className="text-[11px] text-cream-400">
                {t('est')} {fmtTime(b.estimated_start_time, lang)}
              </span>
            )}
          </div>
        </div>
      </div>

      {active && (
        <div className="mt-3 flex gap-2">
          <button
            onClick={onComplete}
            className="flex-1 rounded-xl bg-emerald-400/90 px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-charcoal-950 transition active:scale-[0.99]"
          >
            {t('markCompleted')}
          </button>
          <button
            onClick={onCancel}
            className="flex-1 rounded-xl border border-red-400/40 bg-red-500/10 px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-red-300 transition active:scale-[0.99]"
          >
            {t('markCancelled')}
          </button>
        </div>
      )}
    </li>
  );
}
