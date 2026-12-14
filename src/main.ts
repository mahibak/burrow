import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import '@fontsource/nunito/500.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import './ui/styles.css';
import { advance } from './game/engine';
import { load, save } from './game/save';
import { App } from './ui/app';

const state = load(Date.now());

// Catch up on everything that happened while the app was closed, before anything is drawn.
const now = Date.now();
advance(state, Math.max(0, now - state.lastTickMs) / 3.6e6, Math.random);
state.lastTickMs = now;

const persist = () => {
  try {
    save(state);
  } catch (e) {
    console.warn('Could not save', e);
  }
};
persist();

const app = new App(state, persist);

let last = performance.now();
function loop(t: number) {
  const dt = Math.min(0.1, (t - last) / 1000);
  last = t;
  app.frame(Date.now(), dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

setInterval(persist, 10000);

// ---- Screen wake lock while the dig is on screen -------------------------
let lock: WakeLockSentinel | null = null;
async function updateWakeLock() {
  const want = state.settings.keepAwake && document.visibilityState === 'visible';
  try {
    if (want && !lock && 'wakeLock' in navigator) {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => (lock = null));
    } else if (!want && lock) {
      await lock.release();
      lock = null;
    }
  } catch {
    lock = null; // battery saver or unsupported: fine, the game still works
  }
}
document.addEventListener('burrow:wakelock', updateWakeLock);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    app.pause();
    persist();
  } else {
    last = performance.now();
  }
  updateWakeLock();
});
window.addEventListener('pagehide', persist);
updateWakeLock();

// ---- Offline install --------------------------------------------------------
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('Service worker failed', e));
}
navigator.storage?.persist?.().catch(() => {});
