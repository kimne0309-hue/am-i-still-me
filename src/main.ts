/**
 * Entry point: bootstraps the shared AppContext, background layers, and the scene manager.
 */
import './styles/base.css';
import './styles/screens.css';
import { mountAtmosphere } from './render/atmosphere';
import { mountFx } from './render/fx';
import { parseQuery } from './core/leave';
import { initPortraits, observeScenes } from './ui/portraits';
import { createContext, installErrorHandlers, jump, mountScenes } from './ui/scenes';
import { installSound, play } from './audio/sound';
import { mountMuteButton } from './ui/components/mute-button';
import { setInkDropSoundHook } from './ui/transitions/ink-drop';
import { registerLanding, setAudioUnlockHook } from './ui/screens/landing';
import { registerOffering, setWebcamHook } from './ui/screens/offering';
import { registerFraming } from './ui/screens/framing';
import { registerPreparing } from './ui/screens/preparing';
import { registerRitual } from './ui/screens/ritual';
import { registerQuestion } from './ui/screens/question';
import { registerShip } from './ui/screens/ship';
import { registerVerdict } from './ui/screens/verdict';
import { registerRestore } from './ui/screens/restore';
import { installRunReset } from './ui/run-reset';
import { openWebcamPanel } from './ui/components/webcam-panel';
import { mountLeave } from './ui/components/leave-button';
import { installCertificateHook } from './ui/certificate-hook';
import { installTestHooks } from './ui/test-hooks';
import { preloadFonts } from './ui/fonts';

const query = parseQuery(location.search);
/** The single shared context: error handler, Leave flow and `window.__app` all use it. */
const ctx = createContext(query.seed);

preloadFonts();
mountAtmosphere(document.body);
initPortraits(document.body);
mountFx(document.body);

const app = document.querySelector<HTMLDivElement>('#app');
if (app) {
  mountScenes(app);
  observeScenes();
}
registerLanding();
registerOffering();
registerFraming();
registerPreparing(ctx);
registerRitual();
registerQuestion();
registerShip();
registerVerdict();
registerRestore();
installRunReset();
setWebcamHook(openWebcamPanel);
installCertificateHook();
installErrorHandlers(ctx);
mountLeave(ctx);
// Audio: nothing is created until the BEGIN click unlocks it (R12.2).
setAudioUnlockHook(installSound());
setInkDropSoundHook(() => play('whoosh'));
mountMuteButton();
if (query.test) installTestHooks(ctx);
// Play the landing entrance on first load (the scene manager unlocks input when it resolves).
void jump('landing', ctx);
