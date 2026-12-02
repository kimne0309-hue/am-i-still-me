/**
 * Persistent mute button (R12, design-system "a mute toggle is always visible") and the M key.
 * It sits top-left so it never clashes with the Leave button (top-right). It is not blocked by
 * the busy lock. The M key works on every scene, except while typing or while the modal Leave
 * dialog is open (the dialog traps focus, so a hidden toggle would surprise the user).
 */
import { onMuteChange, play, isMuted, toggleMuted } from '../../audio/sound';
import { getStrings } from '../../core/i18n';
import { shouldHandleMuteKey } from '../../core/audio-model';

let mounted = false;

/** Mount the mute button and the M shortcut. Idempotent. */
export function mountMuteButton(parent: HTMLElement = document.body): void {
  if (mounted) return;
  mounted = true;
  const t = getStrings();

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'mute-btn';
  button.setAttribute('aria-keyshortcuts', 'M');
  button.setAttribute('aria-label', t.mute_label);
  const icon = document.createElement('span');
  icon.className = 'mute-btn__icon';
  icon.setAttribute('aria-hidden', 'true');
  const label = document.createElement('span');
  label.className = 'mute-btn__label';
  button.append(icon, label);
  parent.append(button);

  const sync = (muted: boolean): void => {
    button.setAttribute('aria-pressed', String(!muted));
    label.textContent = muted ? t.mute_off : t.mute_on;
    button.dataset.muted = String(muted);
  };
  // aria-pressed = "sound is on", matching the label "Sound".
  sync(isMuted());
  onMuteChange(sync);

  button.addEventListener('click', () => {
    if (!toggleMuted()) play('click');
  });

  document.addEventListener('keydown', (e) => {
    const target = e.target;
    const typing =
      target instanceof HTMLElement &&
      (target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target.isContentEditable);
    const handled = shouldHandleMuteKey(
      e.key,
      { ctrl: e.ctrlKey, meta: e.metaKey, alt: e.altKey, shift: e.shiftKey, repeat: e.repeat },
      { typing, dialogOpen: document.querySelector('.leave-overlay:not([hidden])') !== null },
    );
    if (!handled) return;
    e.preventDefault();
    if (!toggleMuted()) play('click');
  });
}
