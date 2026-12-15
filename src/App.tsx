import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchQueue } from './lib/api';
import type { QueueState } from './lib/types';
import PublicHome from './components/PublicHome';
import Admin from './components/Admin';

export default function App() {
  const [data, setData] = useState<QueueState | null>(null);
  const [online, setOnline] = useState(true);
  const [booted, setBooted] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);
  const [route, setRoute] = useState<'home' | 'admin'>(() =>
    window.location.hash === '#admin' ? 'admin' : 'home',
  );
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const next = await fetchQueue();
      setData(next);
      setOnline(true);
      setFatal(null);
    } catch (err: any) {
      setOnline(false);
      setData((prev) => {
        if (!prev) setFatal(err?.message || 'Could not load the queue.');
        return prev;
      });
    } finally {
      busy.current = false;
      setBooted(true);
    }
  }, []);

  // Initial load
  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Live polling (simple, self-healing — retries slower when offline)
  useEffect(() => {
    let stopped = false;
    let timer = 0;
    const tick = async () => {
      if (stopped) return;
      if (!document.hidden) await refresh();
      if (stopped) return;
      timer = window.setTimeout(tick, online ? 3000 : 6000);
    };
    timer = window.setTimeout(tick, online ? 3000 : 6000);

    const onVisible = () => {
      if (!document.hidden) void refresh();
    };
    const onOnline = () => void refresh();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    window.addEventListener('focus', onOnline);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('focus', onOnline);
    };
  }, [refresh, online]);

  useEffect(() => {
    const onHash = () => setRoute(window.location.hash === '#admin' ? 'admin' : 'home');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  if (!data) {
    if (booted && fatal) {
      return (
        <div className="mx-auto flex min-h-screen max-w-sm flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="font-display text-3xl text-cream-50">Can't reach the salon</p>
          <p className="text-sm text-cream-400">{fatal}</p>
          <button onClick={() => void refresh()} className="btn-primary">
            Try Again
          </button>
        </div>
      );
    }
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-charcoal-600 border-t-brass-500" />
        <p className="label">Loading live queue</p>
      </div>
    );
  }

  return (
    <>
      {!online && (
        <div className="sticky top-0 z-40 bg-red-500/90 px-4 py-1.5 text-center text-[11px] font-semibold uppercase tracking-[0.16em] text-charcoal-950">
          Connection lost — reconnecting…
        </div>
      )}
      {route === 'admin' ? (
        <Admin data={data} online={online} onRefresh={() => void refresh()} />
      ) : (
        <PublicHome data={data} online={online} onRefresh={() => void refresh()} />
      )}
    </>
  );
}
