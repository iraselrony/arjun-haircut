import { useState } from 'react';
import { ADMIN_PIN } from '../config';
import { useI18n } from '../lib/i18n';
import { Overlay } from './BookingFlow';

/**
 * 4-digit PIN confirmation used by the quick "Mark Completed / Cancelled"
 * actions on the public queue. Same PIN as the admin dashboard.
 */
export function PinPrompt({
  title,
  sub,
  onCancel,
  onSuccess,
}: {
  title: string;
  sub?: string;
  onCancel: () => void;
  onSuccess: () => Promise<void> | void;
}) {
  const { t } = useI18n();
  const [pin, setPin] = useState('');
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (pin !== ADMIN_PIN) {
      setWrong(true);
      setPin('');
      return;
    }
    setBusy(true);
    try {
      await onSuccess();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Overlay onClose={onCancel}>
      <div className="text-center">
        <h2 className="font-display text-2xl leading-snug text-cream-50 sm:text-3xl">{title}</h2>
        {sub && <p className="mt-2 text-sm text-cream-400">{sub}</p>}
      </div>
      <form onSubmit={submit} className="mt-5 space-y-4">
        <input
          className="input num text-center text-2xl tracking-[0.5em]"
          type="password"
          inputMode="numeric"
          autoFocus
          maxLength={4}
          value={pin}
          placeholder="••••"
          aria-label={t('pinTitle')}
          onChange={(e) => {
            setPin(e.target.value.replace(/\D/g, '').slice(0, 4));
            setWrong(false);
          }}
        />
        <p className="text-center text-xs text-cream-500">{t('pinSub')}</p>
        {wrong && <p className="text-center text-sm text-red-300">{t('pinWrong')}</p>}
        <button type="submit" className="btn-primary" disabled={busy || pin.length !== 4}>
          {t('pinConfirmBtn')}
        </button>
        <button type="button" className="btn-ghost w-full" onClick={onCancel} disabled={busy}>
          {t('pinCancelBtn')}
        </button>
      </form>
    </Overlay>
  );
}
