/**
 * Webcam panel (R3), shown inside the offering scene (no FSM state of its own).
 * Mirrored live preview, 3-2-1 countdown, mirrored capture, idempotent track cleanup.
 * The captured frame lives in memory only: never uploaded, stored or logged.
 */
import { getStrings, type Strings } from '../../core/i18n';
import { cameraErrorKey, captureSize, COUNTDOWN, mirrorTransform } from '../../core/webcam';
import { anim, fadeIn, fadeOut, fadeUp, popIn, wait } from '../../motion/animate';
import { squishy } from '../../motion/micro';
import { disposeCanvas } from '../../render/image';
import { getEpoch, getScene, isBusy, onSceneChange, type AppContext } from '../scenes';
import { acceptCanvas } from '../screens/offering';
import { onLeave } from './leave-button';

/** One open panel: its elements, stream and cancellation flag. */
interface Session {
  readonly ep: number;
  readonly ctx: AppContext;
  readonly root: HTMLElement;
  readonly host: HTMLElement;
  readonly panel: HTMLElement;
  readonly video: HTMLVideoElement;
  readonly count: HTMLElement;
  readonly message: HTMLElement;
  readonly live: HTMLElement;
  readonly captureBtn: HTMLButtonElement;
  readonly cancelBtn: HTMLButtonElement;
  readonly returnFocus: HTMLElement | null;
  stream: MediaStream | null;
  closed: boolean;
  counting: boolean;
}

let active: Session | null = null;
let globalsInstalled = false;

/** Stop every track and detach the stream. Safe to call repeatedly. */
function stopCamera(s: Session): void {
  const stream = s.stream;
  s.stream = null;
  if (stream) for (const track of stream.getTracks()) track.stop();
  s.video.srcObject = null;
}

/** Close the panel (idempotent): stop the camera, remove the panel, show the cards again. */
function closePanel(s: Session, restoreFocus: boolean): void {
  if (s.closed) return;
  s.closed = true;
  stopCamera(s);
  s.video.pause();
  s.panel.getAnimations({ subtree: true }).forEach((a) => a.cancel());
  s.panel.remove();
  s.host.classList.remove('is-webcam', 'is-webcam-error');
  if (active === s) active = null;
  if (restoreFocus && s.returnFocus && s.returnFocus.isConnected) s.returnFocus.focus({ preventScroll: true });
}

function installGlobals(): void {
  if (globalsInstalled) return;
  globalsInstalled = true;
  const shut = (): void => {
    if (active) closePanel(active, false);
  };
  onSceneChange((scene) => {
    if (scene !== 'offering') shut();
  });
  onLeave(shut);
  window.addEventListener('pagehide', shut);
}

function showError(s: Session, t: Strings, name: string | null): void {
  const key = cameraErrorKey(name);
  s.message.textContent = t[key];
  s.message.hidden = false;
  s.video.hidden = true;
  s.count.hidden = true;
  s.captureBtn.hidden = true;
  s.host.classList.add('is-webcam-error'); // upload card stays visible
  void anim(s.message, fadeUp, { ease: 'pop' });
  s.message.focus({ preventScroll: true });
}

/** True when the session was closed or the app moved on (restart, jump, scene change). */
function stale(s: Session): boolean {
  return s.closed || s.ep !== getEpoch() || getScene() !== 'offering';
}

async function runCountdown(s: Session, t: Strings): Promise<boolean> {
  for (const n of COUNTDOWN) {
    s.count.getAnimations().forEach((a) => a.cancel());
    s.count.textContent = String(n);
    s.count.style.opacity = '1';
    s.live.textContent = `${t.webcam_countdown_sr} ${n}`;
    await anim(s.count, popIn, { ease: 'pop' });
    if (stale(s)) return false;
    await wait(420);
    if (stale(s)) return false;
    await anim(s.count, fadeOut, { ease: 'out', dur: 260, fill: 'forwards' });
    if (stale(s)) return false;
  }
  s.count.getAnimations().forEach((a) => a.cancel());
  s.count.textContent = '';
  return true;
}

/** Draw the current frame mirrored into a canvas of at most 1024 px on the long side. */
function grabFrame(video: HTMLVideoElement): HTMLCanvasElement | null {
  const size = captureSize(video.videoWidth, video.videoHeight);
  if (!size) return null;
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const g = canvas.getContext('2d');
  if (!g) {
    disposeCanvas(canvas);
    return null;
  }
  const m = mirrorTransform(size.width);
  g.setTransform(m.a, 0, 0, 1, m.e, 0);
  g.imageSmoothingQuality = 'high';
  g.drawImage(video, 0, 0, size.width, size.height);
  g.setTransform(1, 0, 0, 1, 0, 0);
  return canvas;
}

async function capture(s: Session, t: Strings): Promise<void> {
  if (s.counting || s.closed) return;
  s.counting = true;
  s.captureBtn.disabled = true;
  const done = await runCountdown(s, t);
  if (!done) {
    closePanel(s, false);
    return;
  }
  const canvas = grabFrame(s.video);
  s.live.textContent = t.webcam_captured_sr;
  const { ctx, ep } = s;
  if (!canvas) {
    s.counting = false;
    showError(s, t, 'UnknownError');
    return;
  }
  closePanel(s, false); // stops all tracks before leaving the scene
  await acceptCanvas(canvas, ctx, ep, 'webcam');
}

function button(label: string, cls: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = label;
  squishy(b);
  return b;
}

/**
 * Open the webcam panel inside the offering scene and request the camera.
 * Used as the offering's webcam hook. Ignored while busy or when already open.
 */
export function openWebcamPanel(ctx: AppContext): void {
  if (active || isBusy() || getScene() !== 'offering') return;
  const host = document.querySelector<HTMLElement>('[data-scene="offering"] .offering');
  const root = document.querySelector<HTMLElement>('[data-scene="offering"]');
  if (!host || !root) return;
  installGlobals();
  const t = getStrings();

  const panel = document.createElement('div');
  panel.className = 'webcam';
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', t.offering_webcam_title);

  const frame = document.createElement('div');
  frame.className = 'webcam__frame';
  const video = document.createElement('video');
  video.className = 'webcam__video';
  video.autoplay = true;
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('aria-label', t.webcam_preview_label);
  const count = document.createElement('div');
  count.className = 'webcam__count';
  count.setAttribute('aria-hidden', 'true');
  frame.append(video, count);

  const message = document.createElement('p');
  message.className = 'webcam__message';
  message.setAttribute('role', 'alert');
  message.tabIndex = -1;
  message.hidden = true;

  const live = document.createElement('div');
  live.className = 'sr-only';
  live.setAttribute('aria-live', 'polite');
  live.textContent = t.webcam_starting;

  const actions = document.createElement('div');
  actions.className = 'webcam__actions';
  const captureBtn = button(t.webcam_capture, 'btn btn--primary webcam__capture');
  captureBtn.disabled = true;
  const cancelBtn = button(t.webcam_cancel, 'btn btn--ghost webcam__cancel');
  actions.append(captureBtn, cancelBtn);

  panel.append(frame, message, live, actions);
  const cards = host.querySelector('.offering__cards');
  if (cards) host.insertBefore(panel, cards);
  else host.append(panel);
  host.classList.add('is-webcam');

  const session: Session = {
    ep: getEpoch(),
    ctx,
    root,
    host,
    panel,
    video,
    count,
    message,
    live,
    captureBtn,
    cancelBtn,
    returnFocus: document.activeElement instanceof HTMLElement ? document.activeElement : null,
    stream: null,
    closed: false,
    counting: false,
  };
  active = session;

  cancelBtn.addEventListener('click', () => closePanel(session, true));
  captureBtn.addEventListener('click', () => void capture(session, t));
  void anim(panel, fadeUp, { ease: 'pop' });
  cancelBtn.focus({ preventScroll: true });

  void start(session, t);
}

async function start(s: Session, t: Strings): Promise<void> {
  const md = navigator.mediaDevices;
  if (!md || typeof md.getUserMedia !== 'function') {
    showError(s, t, null);
    return;
  }
  let stream: MediaStream;
  try {
    stream = await md.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 1280 } },
      audio: false,
    });
  } catch (e) {
    if (stale(s)) return;
    showError(s, t, e instanceof DOMException ? e.name : 'UnknownError');
    return;
  }
  if (stale(s)) {
    for (const track of stream.getTracks()) track.stop(); // closed while the prompt was open
    if (!s.closed) closePanel(s, false);
    return;
  }
  s.stream = stream;
  s.video.srcObject = stream;
  try {
    await s.video.play();
  } catch {
    // autoplay is already requested; a rejected play() is not fatal
  }
  if (stale(s)) {
    if (!s.closed) closePanel(s, false);
    return;
  }
  s.captureBtn.disabled = false;
  s.live.textContent = '';
  void anim(s.video, fadeIn, { ease: 'gentle' });
  s.captureBtn.focus({ preventScroll: true });
}
