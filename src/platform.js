// Browser and iOS specifics, kept out of the logic and the rendering.

export function isStandalone() {
  try { if (window.matchMedia('(display-mode: standalone)').matches) return true; } catch { /* no matchMedia */ }
  return navigator.standalone === true;
}

export const wakeLock = {
  sentinel: null,
  async request() {
    if (!('wakeLock' in navigator)) return false;
    try {
      if (this.sentinel && !this.sentinel.released) return true;
      this.sentinel = await navigator.wakeLock.request('screen');
      this.sentinel.addEventListener('release', () => { this.sentinel = null; });
      return true;
    } catch { return false; }
  },
  async release() {
    try { if (this.sentinel) await this.sentinel.release(); } catch { /* already released */ }
    this.sentinel = null;
  },
};

// Call synchronously inside the tap handler: Safari only allows clipboard writes during the tap.
export function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
  return Promise.reject(new Error('Clipboard not available'));
}

export function canShareFiles() {
  try { return !!(navigator.share && navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.txt', { type: 'text/plain' })] })); } catch { return false; }
}
export async function shareFile(name, text, type) {
  let file = new File([text], name, { type });
  if (navigator.canShare && !navigator.canShare({ files: [file] })) file = new File([text], name, { type: 'text/plain' });
  await navigator.share({ files: [file] });
}

export function readFileText(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error || new Error('Could not read the file'));
    r.readAsText(file);
  });
}

export async function requestPersist() {
  if (!navigator.storage || !navigator.storage.persist) return { supported: false, granted: false };
  try {
    if (navigator.storage.persisted && (await navigator.storage.persisted())) return { supported: true, granted: true };
    const granted = await navigator.storage.persist();
    return { supported: true, granted: !!granted };
  } catch { return { supported: true, granted: false }; }
}

// Registers the service worker and reports when a new version is installed and waiting.
export function registerServiceWorker(onUpdateReady) {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    const watch = (worker) => {
      if (!worker) return;
      worker.addEventListener('statechange', () => { if (worker.state === 'installed' && navigator.serviceWorker.controller) onUpdateReady(); });
    };
    if (reg.waiting && navigator.serviceWorker.controller) onUpdateReady();
    watch(reg.installing);
    reg.addEventListener('updatefound', () => watch(reg.installing));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
}
