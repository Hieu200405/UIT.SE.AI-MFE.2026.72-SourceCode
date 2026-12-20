import { useEffect } from 'react';
import type { FacadeClient } from '@app/facade-client';

const learningRoutes = new Set(['/learn', '/learn/sample', '/practice', '/chat']);
const localDay = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};
const sessionId = () => globalThis.crypto?.randomUUID?.() ?? `learn-${Date.now()}-${Math.random().toString(36).slice(2)}`;

/** Đếm thời gian trên màn học khi tab hiện và người học còn tương tác. */
export function LearningActivityTracker({ path, client, enabled }: { path: string; client: FacadeClient; enabled: boolean }) {
  useEffect(() => {
    if (!enabled || !learningRoutes.has(path)) return;
    let id = sessionId();
    let day = localDay();
    let seconds = 0;
    let saved = 0;
    let lastTick = Date.now();
    let lastInteraction = lastTick;
    let busy = false;
    let flushAgain = false;
    const interact = () => { lastInteraction = Date.now(); };
    const flush = () => {
      const total = Math.floor(seconds);
      if (total <= saved || busy) { if (busy && total > saved) flushAgain = true; return; }
      busy = true;
      void client.recordLearningActivity(id, day, total).then(result => { saved = Math.max(saved, result.sessionSeconds); })
        .catch(() => { /* 次の周期で再送する */ })
        .finally(() => { busy = false; if (flushAgain) { flushAgain = false; flush(); } });
    };
    const tick = () => {
      const now = Date.now();
      if (day !== localDay()) { flush(); id = sessionId(); day = localDay(); seconds = 0; saved = 0; lastTick = now; lastInteraction = now; }
      const elapsed = Math.min(2, Math.max(0, (now - lastTick) / 1000));
      if (document.visibilityState === 'visible' && now - lastInteraction <= 60) seconds += elapsed;
      lastTick = now;
      if (Math.floor(seconds) - saved >= 15) flush();
    };
    const events = ['pointerdown', 'keydown', 'touchstart', 'scroll'] as const;
    events.forEach(event => window.addEventListener(event, interact, { passive: true }));
    const timer = window.setInterval(tick, 1000);
    const onHide = () => { tick(); flush(); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    return () => {
      tick(); flush();
      window.clearInterval(timer);
      events.forEach(event => window.removeEventListener(event, interact));
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
    };
  }, [client, enabled, path]);
  return null;
}
