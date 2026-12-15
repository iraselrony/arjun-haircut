import { useState } from 'react';
import type { ReactNode } from 'react';
import type { Booking, QueueState } from '../lib/types';
import { fmtDateLong, fmtTime, fmtTimeLabel, pad2 } from '../lib/format';
import { statusMeta } from '../lib/status';
import { BookingFlow, LookupModal } from './BookingFlow';

interface Props {
  data: QueueState;
  online: boolean;
  onRefresh: () => void;
}

export default function PublicHome({ data, online, onRefresh }: Props) {
  const [modal, setModal] = useState<'book' | 'lookup' | null>(null);

  const { settings, stats, bookings } = data;
  const nowServing = bookings.filter((b) => b.status === 'in_service');

  return (
    <div className="mx-auto min-h-screen w-full max-w-2xl px-4 pb-16 pt-6 sm:px-6">
      {/* Top status row */}
      <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-[0.2em]">
        <span className="inline-flex items-center gap-2 text-emerald-300">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          </span>
          {online ? 'Live Queue' : 'Reconnecting…'}
        </span>
        <span className={data.salon_open && data.booking_allowed ? 'text-brass-400' : 'text-cream-500'}>
          {data.salon_open ? (data.booking_allowed ? 'Booking Open' : 'Salon Open') : 'Salon Closed'}
        </span>
      </div>

      {/* Brand */}
      <header className="pb-7 pt-8 text-center">
        <h1 className="font-display text-4xl font-semibold tracking-[0.18em] text-cream-50 sm:text-5xl">
          O FOR HAIRCUT
        </h1>
        <div className="mx-auto mt-3 flex items-center justify-center gap-3">
          <span className="h-px w-8 bg-brass-500/60" />
          <span className="label text-brass-400">Barber Studio</span>
          <span className="h-px w-8 bg-brass-500/60" />
        </div>
        <p className="mt-4 text-sm text-cream-300">{fmtDateLong(data.business_date)}</p>
        <p className="mt-1 text-xs text-cream-500">
          Open {fmtTimeLabel(settings.opening_time)} – {fmtTimeLabel(settings.closing_time)} · Booking from{' '}
          {fmtTimeLabel(settings.booking_start_time)}
        </p>
      </header>

      {/* Stats */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Waiting" value={stats.waiting} />
        <Stat label="In Service" value={stats.in_service} accent="orange" />
        <Stat label="Completed" value={stats.completed} accent="green" />
        <Stat label="Total Today" value={stats.total} />
      </section>

      {/* CTA */}
      <section className="mt-6 space-y-3">
        {data.booking_allowed ? (
          <button onClick={() => setModal('book')} className="btn-primary">
            Book Your Queue
          </button>
        ) : (
          <div className="card px-5 py-4 text-center">
            <p className="text-sm text-cream-300">{data.booking_block_reason ?? 'Booking is closed.'}</p>
            <p className="mt-1 text-xs text-cream-500">You can still watch the live queue below.</p>
          </div>
        )}
        <button onClick={() => setModal('lookup')} className="btn-ghost w-full">
          Already booked? Check my status
        </button>
      </section>

      {/* Now serving */}
      {nowServing.length > 0 && (
        <section className="mt-8">
          <SectionTitle>In the chair now</SectionTitle>
          <div className="mt-3 space-y-3">
            {nowServing.map((b) => (
              <div key={b.id} className="card border-orange-500/40 bg-orange-500/[0.06] p-4">
                <div className="flex items-center gap-4">
                  <div className="w-14 text-center">
                    <p className="font-display text-4xl leading-none text-orange-300">{pad2(b.queue_number)}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-cream-50">{b.display_name}</p>
                    <p className="mt-0.5 text-xs text-cream-400">
                      {b.barber_name} · started {fmtTime(b.estimated_start_time)}
                    </p>
                  </div>
                  <span className="pill bg-orange-500/15 text-orange-300">{statusMeta.in_service.label}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Live queue */}
      <section className="mt-8">
        <div className="flex items-baseline justify-between">
          <SectionTitle>Live Queue</SectionTitle>
          <span className="text-[11px] text-cream-500">updates automatically</span>
        </div>

        {bookings.length === 0 ? (
          <div className="card mt-3 px-6 py-10 text-center">
            <p className="font-display text-2xl text-cream-100">No one in the queue yet</p>
            <p className="mt-1 text-sm text-cream-400">Be the first — your seat is waiting.</p>
          </div>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {bookings.map((b) => (
              <QueueCard key={b.id} booking={b} />
            ))}
          </ul>
        )}
      </section>

      {/* Footer */}
      <footer className="mt-14 flex flex-col items-center gap-3 pb-4 text-center">
        <p className="text-[11px] text-cream-500">Walk-ins welcome · Cash &amp; bKash</p>
        <button
          onClick={() => {
            window.location.hash = '#admin';
          }}
          className="text-[10px] uppercase tracking-[0.22em] text-cream-500/60 underline-offset-4 transition hover:text-cream-300"
        >
          Admin Access
        </button>
      </footer>

      {modal === 'book' && (
        <BookingFlow onClose={() => setModal(null)} onBooked={() => onRefresh()} />
      )}
      {modal === 'lookup' && <LookupModal onClose={() => setModal(null)} />}
    </div>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-cream-400">{children}</h2>;
}

function Stat({ label, value, accent }: { label: string; value: number; accent?: 'orange' | 'green' }) {
  const tone =
    accent === 'orange' ? 'text-orange-300' : accent === 'green' ? 'text-emerald-300' : 'text-cream-50';
  return (
    <div className="card px-4 py-4 text-center">
      <p className={`font-display text-4xl leading-none ${tone}`}>{value}</p>
      <p className="label mt-2">{label}</p>
    </div>
  );
}

function QueueCard({ booking: b }: { booking: Booking }) {
  const meta = statusMeta[b.status];
  return (
    <li
      className={`card flex items-center gap-4 p-4 transition ${meta.faded ? 'opacity-45' : ''} ${
        b.status === 'in_service' ? 'border-orange-500/40' : ''
      } ${b.status === 'completed' ? 'border-emerald-500/25' : ''}`}
    >
      <div className="w-14 shrink-0 text-center">
        <p
          className={`font-display text-4xl leading-none ${
            b.status === 'completed' ? 'text-emerald-300' : b.status === 'in_service' ? 'text-orange-300' : 'text-cream-100'
          }`}
        >
          {pad2(b.queue_number)}
        </p>
        <p className="mt-1 text-[9px] uppercase tracking-[0.18em] text-cream-500">Queue</p>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate font-medium text-cream-50">{b.display_name}</p>
          {b.status === 'completed' && (
            <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-emerald-400" fill="none" stroke="currentColor" strokeWidth="3">
              <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </div>
        <p className="mt-0.5 text-xs text-cream-400">{b.barber_name}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className={`pill ${meta.pill}`}>{meta.label}</span>
          {b.status === 'waiting' && (
            <span className="text-[11px] text-cream-400">est. {fmtTime(b.estimated_start_time)}</span>
          )}
        </div>
      </div>
    </li>
  );
}
