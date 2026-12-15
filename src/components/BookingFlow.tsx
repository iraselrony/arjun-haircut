import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { api, ApiError } from '../lib/api';
import type { Booking } from '../lib/types';
import { fmtQueue, fmtTime, fmtWait, nextSlots } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { statusMeta } from '../lib/status';

/* ------------------------------------------------------------------ */
/* Confirmed booking / lookup result card                              */
/* ------------------------------------------------------------------ */

export function BookingResult({ booking, compact = false }: { booking: Booking; compact?: boolean }) {
  const { t, lang } = useI18n();
  const meta = statusMeta[booking.status];
  return (
    <div className="card overflow-hidden">
      <div className="border-b border-charcoal-700 bg-charcoal-900/60 px-5 py-6 text-center">
        <p className="label">{t('yourQueue')}</p>
        <p className="num mt-1 text-6xl font-semibold leading-none text-brass-400">
          #{fmtQueue(booking.queue_number, lang)}
        </p>
        <p className="mt-3 font-display text-2xl text-cream-100">{booking.display_name}</p>
        <span className={`pill mt-3 ${meta.pill}`}>{t(meta.labelKey)}</span>
      </div>
      <dl className="grid grid-cols-2 gap-px bg-charcoal-700/60">
        <Cell label={t('barberLabel')} value={booking.barber_name} />
        {!compact && <Cell label={t('peopleAhead')} value={String(booking.people_ahead).replace(/\d/g, (d) => (lang === 'bn' ? '০১২৩৪৫৬৭৮৯'[Number(d)] : d))} />}
        {!compact && <Cell label={t('estWait')} value={fmtWait(booking.wait_minutes, lang)} />}
        <Cell
          label={booking.status === 'in_service' ? t('inServiceSince') : t('estStart')}
          value={fmtTime(booking.estimated_start_time, lang)}
        />
        {compact && <Cell label={t('queueNumberLabel')} value={`#${fmtQueue(booking.queue_number, lang)}`} />}
      </dl>
    </div>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-charcoal-850 px-4 py-3.5">
      <dt className="label">{label}</dt>
      <dd className="num mt-1 text-base font-medium text-cream-100">{value}</dd>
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
  const { t, lang } = useI18n();
  const [step, setStep] = useState<Step>('form');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [slotMode, setSlotMode] = useState<'now' | 'slot'>('now');
  const slots = nextSlots(lang);
  const [slotIso, setSlotIso] = useState(() => slots[0]?.iso ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);

  const digits = phone.replace(/\D/g, '');
  const formValid = name.trim().length >= 2 && digits.length >= 10;

  function goConfirm(e: FormEvent) {
    e.preventDefault();
    if (!formValid) {
      setError(name.trim().length < 2 ? t('errName') : t('errPhone'));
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
      const res = await api.book(name.trim(), digits, slotMode === 'slot' && slotIso ? slotIso : undefined);
      setBooking(res.booking);
      setStep('success');
      onBooked(res.booking);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : t('errBookFailed');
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
          <ModalHeading title={t('bookTitle')} sub={t('bookSub')} />
          <div className="space-y-3">
            <div>
              <label className="label mb-1.5 block">{t('yourName')}</label>
              <input
                className="input"
                placeholder={t('namePlaceholder')}
                value={name}
                autoFocus
                maxLength={60}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <label className="label mb-1.5 block">{t('mobileNumber')}</label>
              <input
                className="input"
                placeholder={t('phonePlaceholder')}
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                value={phone}
                maxLength={15}
                onChange={(e) => setPhone(e.target.value)}
              />
              <p className="mt-1.5 text-[11px] text-cream-500">{t('phoneHint')}</p>
            </div>
            <div>
              <label className="label mb-1.5 block">{t('whenLabel')}</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSlotMode('now')}
                  className={`rounded-xl px-3 py-3 text-xs font-semibold transition ${
                    slotMode === 'now'
                      ? 'bg-brass-500 text-charcoal-950'
                      : 'border border-charcoal-600 text-cream-200'
                  }`}
                >
                  {t('whenNow')}
                </button>
                <button
                  type="button"
                  onClick={() => setSlotMode('slot')}
                  className={`rounded-xl px-3 py-3 text-xs font-semibold transition ${
                    slotMode === 'slot'
                      ? 'bg-brass-500 text-charcoal-950'
                      : 'border border-charcoal-600 text-cream-200'
                  }`}
                >
                  {t('whenLater')}
                </button>
              </div>
              {slotMode === 'slot' && (
                <>
                  <select
                    className="input mt-2"
                    value={slotIso}
                    onChange={(e) => setSlotIso(e.target.value)}
                    aria-label={t('timeLabel')}
                  >
                    {slots.map((s) => (
                      <option key={s.iso} value={s.iso}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1.5 text-[11px] text-cream-500">{t('slotNote')}</p>
                </>
              )}
            </div>
          </div>
          {error && <p className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
          <button type="submit" className="btn-primary">
            {t('continueBtn')}
          </button>
        </form>
      )}

      {step === 'confirm' && (
        <div className="space-y-5">
          <ModalHeading title={t('confirmTitle')} sub={t('confirmSub')} />
          <div className="card divide-y divide-charcoal-700/70 overflow-hidden">
            <Row label={t('nameLabel')} value={name.trim()} />
            <Row label={t('mobileLabel')} value={digits} />
            <Row label={t('haircutLabel')} value={t('haircutToday')} />
            <Row
              label={t('timeLabel')}
              value={slotMode === 'slot' && slotIso ? fmtTime(slotIso, lang) : t('nowOption')}
            />
          </div>
          <p className="text-sm text-cream-400">{t('confirmNote')}</p>
          {error && <p className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
          <button onClick={submit} disabled={busy} className="btn-primary">
            {busy ? t('confirming') : t('confirmBooking')}
          </button>
          <button onClick={() => setStep('form')} disabled={busy} className="btn-ghost w-full">
            {t('editDetails')}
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
            <h2 className="font-display text-3xl leading-tight text-cream-50">{t('confirmedTitle')}</h2>
          </div>
          <BookingResult booking={booking} />
          <button onClick={onClose} className="btn-primary">
            {t('backToLiveQueue')}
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
  const { t } = useI18n();
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10) {
      setError(t('errPhone'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.lookup(digits);
      setBooking(res.booking);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('errGeneric'));
      setBooking(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Overlay onClose={onClose}>
      <ModalHeading title={t('myBooking')} sub={t('myBookingSub')} />
      {!booking ? (
        <form onSubmit={submit} className="mt-5 space-y-4">
          <input
            className="input num"
            placeholder={t('phonePlaceholder')}
            type="tel"
            inputMode="numeric"
            autoFocus
            maxLength={15}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          {error && <p className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? t('checking') : t('checkMyQueue')}
          </button>
        </form>
      ) : (
        <div className="mt-5 space-y-4">
          <BookingResult booking={booking} />
          <button onClick={onClose} className="btn-primary">
            {t('backToLiveQueue')}
          </button>
          <button onClick={() => setBooking(null)} className="btn-ghost w-full">
            {t('checkAnother')}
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
      <span className="num text-base font-medium text-cream-100">{value}</span>
    </div>
  );
}
