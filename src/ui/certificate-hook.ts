/**
 * Wires the DOWNLOAD CERTIFICATE button of the verdict screen to the certificate renderer (task 34).
 * Shows a pending state while rendering and ignores re-activation until it finishes.
 */
import { downloadCertificate } from '../render/certificate';
import { getPortraitCanvas } from './portraits';
import { setDownloadHook } from './screens/verdict';
import type { AppContext } from './scenes';

let rendering = false;

/** Register the certificate download handler on the verdict screen. */
export function installCertificateHook(): void {
  setDownloadHook(async (ctx: AppContext) => {
    if (rendering) return;
    rendering = true;
    const btn = document.querySelector<HTMLButtonElement>('.verdict__download');
    btn?.setAttribute('aria-busy', 'true');
    btn?.classList.add('is-rendering');
    if (btn) btn.disabled = true;
    try {
      const { answer1, answer2, gridSize } = ctx.session;
      await downloadCertificate({
        answer1: answer1 ?? 'yes',
        answer2: answer2 ?? 'ghost',
        gridSize,
        portraitA: ctx.viewA ? getPortraitCanvas('A') : null,
        portraitB: ctx.viewB ? getPortraitCanvas('B') : null,
      });
    } finally {
      rendering = false;
      if (btn) btn.disabled = false;
      btn?.removeAttribute('aria-busy');
      btn?.classList.remove('is-rendering');
    }
  });
}
