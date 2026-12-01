/**
 * Leave button + confirm dialog + Escape key (R17.3).
 *
 * Stopping running sequences on leave relies on the EPOCH: `restart(ctx)` increments it, so
 * every async choreography (including ritual auto mode) stops at its next epoch check.
 * Components that own timers outside the epoch (e.g. auto mode's interval) can additionally
 * register with `onLeave(cb)`; callbacks run just before RESTART.
 */
import { escapeOpensDialogIn, leaveVisibleIn } from '../../core/leave';
import { getStrings } from '../../core/i18n';
import type { AppState } from '../../core/state';
import { enter } from '../../motion/animate';
import { squishy } from '../../motion/micro';
import { getScene, onSceneChange, restart, type AppContext } from '../scenes';

const leaveCallbacks = new Set<() => void>();

/** Register a callback that runs when the user confirms Leave (before RESTART). Returns an unsubscribe function. */
export function onLeave(cb: () => void): () => void {
  leaveCallbacks.add(cb);
  return () => {
    leaveCallbacks.delete(cb);
  };
}

let mounted = false;

function isTypingTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  return t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || t.isContentEditable;
}

/**
 * Mount the Leave button, the confirm dialog and the Escape handler. Idempotent.
 * Both live above the scenes at `--z-leave`, so the busy lock does not block them.
 */
export function mountLeave(ctx: AppContext, parent: HTMLElement = document.body): void {
  if (mounted) return;
  mounted = true;
  const t = getStrings();

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn leave-btn';
  button.textContent = t.leave_button;
  button.hidden = true;
  squishy(button);

  const overlay = document.createElement('div');
  overlay.className = 'leave-overlay';
  overlay.hidden = true;
  const dialog = document.createElement('div');
  dialog.className = 'leave-dialog';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'leave-title');
  dialog.setAttribute('aria-describedby', 'leave-body');
  const title = document.createElement('h2');
  title.id = 'leave-title';
  title.className = 'leave-dialog__title';
  title.textContent = t.leave_title;
  const body = document.createElement('p');
  body.id = 'leave-body';
  body.className = 'leave-dialog__body';
  body.textContent = t.leave_body;
  const actions = document.createElement('div');
  actions.className = 'leave-dialog__actions';
  const stay = document.createElement('button');
  stay.type = 'button';
  stay.className = 'btn leave-dialog__btn leave-dialog__btn--primary';
  stay.textContent = t.leave_stay;
  const confirm = document.createElement('button');
  confirm.type = 'button';
  confirm.className = 'btn leave-dialog__btn';
  confirm.textContent = t.leave_confirm;
  squishy(stay);
  squishy(confirm);
  actions.append(stay, confirm);
  dialog.append(title, body, actions);
  overlay.append(dialog);
  parent.append(button, overlay);

  let open = false;
  let returnFocus: HTMLElement | null = null;

  const appRoot = (): HTMLElement | null => document.getElementById('app');

  const openDialog = (): void => {
    if (open) return;
    open = true;
    returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    overlay.hidden = false;
    const app = appRoot();
    if (app) app.inert = true;
    button.inert = true;
    void enter(
      dialog,
      [
        { opacity: 0, transform: 'translateY(16px) scale(.96)', offset: 0 },
        { opacity: 1, transform: 'translateY(0) scale(1)', offset: 1 },
      ],
      { ease: 'pop' },
    );
    void enter(overlay, [{ opacity: 0 }, { opacity: 1 }], { ease: 'gentle', dur: 240 });
    stay.focus({ preventScroll: true });
  };

  const closeDialog = (): void => {
    if (!open) return;
    open = false;
    overlay.hidden = true;
    const app = appRoot();
    if (app) app.inert = false;
    button.inert = false;
    const target = returnFocus && returnFocus.isConnected && !returnFocus.hidden ? returnFocus : null;
    returnFocus = null;
    if (target) target.focus({ preventScroll: true });
  };

  const syncButton = (scene: AppState): void => {
    const show = leaveVisibleIn(scene);
    if (show && button.hidden) {
      button.hidden = false;
      void enter(
        button,
        [
          { opacity: 0, transform: 'translateY(-8px) scale(.96)', offset: 0 },
          { opacity: 1, transform: 'translateY(0) scale(1)', offset: 1 },
        ],
        { ease: 'pop', delay: 300 },
      );
    } else if (!show) {
      button.hidden = true;
    }
    // Leaving a scene while the dialog is open (e.g. error RESTART) closes it.
    if (open && !escapeOpensDialogIn(scene)) closeDialog();
  };
  onSceneChange(syncButton);
  syncButton(getScene());

  button.addEventListener('click', openDialog);
  stay.addEventListener('click', closeDialog);
  confirm.addEventListener('click', () => {
    returnFocus = null;
    closeDialog();
    leaveCallbacks.forEach((cb) => cb());
    void restart(ctx);
  });
  overlay.addEventListener('pointerdown', (e) => {
    if (e.target === overlay) closeDialog();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (isTypingTarget(e.target)) return;
      if (open) {
        e.preventDefault();
        closeDialog();
      } else if (escapeOpensDialogIn(getScene())) {
        e.preventDefault();
        openDialog();
      }
      return;
    }
    if (e.key === 'Tab' && open) {
      // Focus trap: cycle between the two dialog buttons.
      const items = [stay, confirm];
      const idx = items.findIndex((el) => el === document.activeElement);
      e.preventDefault();
      const next = e.shiftKey ? (idx <= 0 ? items.length - 1 : idx - 1) : (idx + 1) % items.length;
      items[next].focus({ preventScroll: true });
    }
  });
}
