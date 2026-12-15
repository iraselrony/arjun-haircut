import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { api, ApiError } from '../lib/api';
import type { Booking } from '../lib/types';
import { fmtTime, fmtWait, pad2 } from '../lib/format';
import { statusMeta } from '../lib/status';

/* ------------------------------------------------------------------ */
/* Confirmed booking / lookup result card                              */
/* ------------------------------------------------------------------ */

export function BookingResult({ booking, compact = false }: { booking: Booking; compact?: boolean }) {
  const meta = statusMeta[booking.status];
  return (
    <div className="card overflow-hidden">
      <div className="border-b border-charcoal-700 bg-charcoal-900/60 px-5 py-6 text-center">
        <p className="label">Your Queue</p>
        <p className="font-display text-7xl leading-none text-brass-400">#{pad2(booking.queue_number)}</p>
        <p className="mt-3 font-display text-2xl text-cream-100">{booking.display_name}</p>
        <span className={`pill mt-3 ${meta.pill}`}>{meta.label}</span>
      </div>
      <dl className="grid grid-cols-2 gap-px bg-charcoal-700/60">
        <Cell label="Barber" value={booking.barber_name} />
        {!compact && <Cell label="People ahead" value={String(booking.people_ahead)} />}
        {!compact && <Cell label="Estimated wait" value={fmtWait(booking.wait_minutes)} />}
        <Cell
          label={booking.status === 'in_service' ? 'In service since' : 'Estimated start'}
          value={fmtTime(booking.estimated_start_time)}
        />
        {compact && <Cell label="Queue number" value={`#${pad2(booking.queue_number)}`} />}
      </dl>
    </div>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-charcoal-850 px-4 py-3.5">
      <dt className="label">{label}</dt>
      <dd className="mt-1 text-base font-medium text-cream-100">{value}</dd>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Booking modal                                                       */
/* ------------------------------------------------------------------ */

type Step = 'form' | 'confirm' | 'success';

export function BookingFlow({
  onClose,
  onBooked,
}: {
  onClose: () => void;
  onBooked: (b: Booking) => void;
}) {
  const [step, setStep] = useState<Step>('form');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);

  const digits = phone.replace(/\D/g, '');
  const formValid = name.trim().length >= 2 && digits.length >= 10;

  function goConfirm(e: FormEvent) {
    e.preventDefault();
    if (!formValid) {
      setError('Please enter your name and a valid mobile number.');
      return;
    }
    setError(null);
    setStep('confirm');
  }

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.book(name.trim(), digits);
      setBooking(res.booking);
      setStep('success');
      onBooked(res.booking);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Could not complete booking. Please try again.';
      setError(msg);
      setStep('form');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Overlay onClose={onClose}>
      {step === 'form' && (
        <form onSubmit={goConfirm} className="space-y-5">
          <ModalHeading title="Book Your Queue" sub="No account. No app. Just your name and number." />
          <div className="space-y-3">
            <div>
              <label className="label mb-1.5 block">Your name</label>
              <input
                className="input"
                placeholder="e.g. Rakib Hasan"
                value={name}
                autoFocus
                maxLength={60}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <label className="label mb-1.5 block">Mobile number</label>
              <input
                className="input"
                placeholder="01XXXXXXXXX"
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                value={phone}
                maxLength={15}
                onChange={(e) => setPhone(e.target.value)}
              />
              <p className="mt-1.5 text-[11px] text-cream-500">
                Used only to find your booking. Never shown publicly.
              </p>
            </div>
          </div>
          {error && <p className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
          <button type="submit" className="btn-primary">
            Continue
          </button>
        </form>
      )}

      {step === 'confirm' && (
        <div className="space-y-5">
          <ModalHeading title="Confirm Booking" sub="Please check your details before we reserve your spot." />
          <div className="card divide-y divide-charcoal-700/70 overflow-hidden">
            <Row label="Name" value={name.trim()} />
            <Row label="Mobile" value={digits} />
            <Row label="Haircut" value="Today's queue" />
          </div>
          <p className="text-sm text-cream-400">
            Your queue number will be assigned the moment you confirm. Please arrive on time — if you miss your turn
            the barber may skip you.
          </p>
          {error && <p className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
          <button onClick={submit} disabled={busy} className="btn-primary">
            {busy ? 'Confirming…' : 'Confirm Booking'}
          </button>
          <button onClick={() => setStep('form')} disabled={busy} className="btn-ghost w-full">
            Edit details
          </button>
        </div>
      )}

      {step === 'success' && booking && (
        <div className="space-y-5">
          <div className="text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15">
              <svg viewBox="0 0 24 24" className="h-6 w-6 text-emerald-400" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <h2 className="font-display text-3xl text-cream-50">Your Queue Is Confirmed!</h2>
          </div>
          <BookingResult booking={booking} />
          <button onClick={onClose} className="btn-primary">
            Back to Live Queue
          </button>
        </div>
      )}
    </Overlay>
  );
}

/* ------------------------------------------------------------------ */
/* Lookup modal                                                        */
/* ------------------------------------------------------------------ */

export function LookupModal({ onClose }: { onClose: () => void }) {
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10) {
      setError('Please enter a valid mobile number.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.lookup(digits);
      setBooking(res.booking);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Lookup failed. Please try again.');
      setBooking(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Overlay onClose={onClose}>
      <ModalHeading title="My Booking" sub="Enter the mobile number you booked with." />
      {!booking ? (
        <form onSubmit={submit} className="mt-5 space-y-4">
          <input
            className="input"
            placeholder="01XXXXXXXXX"
            type="tel"
            inputMode="numeric"
            autoFocus
            maxLength={15}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          {error && <p className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? 'Checking…' : 'Check My Queue'}
          </button>
        </form>
      ) : (
        <div className="mt-5 space-y-4">
          <BookingResult booking={booking} />
          <button onClick={onClose} className="btn-primary">
            Back to Live Queue
          </button>
          <button onClick={() => setBooking(null)} className="btn-ghost w-full">
            Check another number
          </button>
        </div>
      )}
    </Overlay>
  );
}

/* ------------------------------------------------------------------ */
/* Modal primitives                                                    */
/* ------------------------------------------------------------------ */

export function Overlay({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center">
      <div
        className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-charcoal-700 bg-charcoal-900 p-5 shadow-2xl sm:rounded-3xl"
        role="dialog"
        aria-modal="true"
      >
        <div className="mb-1 flex justify-end">
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-charcoal-600 text-cream-300 transition hover:bg-charcoal-800"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ModalHeading({ title, sub }: { title: string; sub: string }) {
  return (
    <div>
      <h2 className="font-display text-3xl leading-tight text-cream-50">{title}</h2>
      <p className="mt-1 text-sm text-cream-400">{sub}</p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between px-4 py-3.5">
      <span className="label">{label}</span>
      <span className="text-base font-medium text-cream-100">{value}</span>
    </div>
  );
}
