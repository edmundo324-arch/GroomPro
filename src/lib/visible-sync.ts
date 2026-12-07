// Refresh a displayed record after reconnect, on return, and while it stays open.
export function watchVisibleView(refresh: () => Promise<void>, {refreshOnFocus=true}={}) {
  let running = false, stopped = false;
  async function run() {
    if (running || stopped || document.hidden || !navigator.onLine) return;
    running = true;
    try { await refresh(); } finally { running = false; }
  }
  const timer = window.setInterval(run, 10000);
  document.addEventListener('visibilitychange', run);
  window.addEventListener('online', run);
  if(refreshOnFocus)window.addEventListener('focus', run);
  return () => {
    stopped = true;
    clearInterval(timer);
    document.removeEventListener('visibilitychange', run);
    window.removeEventListener('online', run);
    if(refreshOnFocus)window.removeEventListener('focus', run);
  };
}
