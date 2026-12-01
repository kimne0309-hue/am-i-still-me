/**
 * Entry point: bootstraps AppContext, background layers, and the scene manager.
 */
import './styles/base.css';
import './styles/screens.css';
import { mountAtmosphere } from './render/atmosphere';
import { initPortraits, observeScenes } from './ui/portraits';
import { createContext, installErrorHandlers, mountScenes } from './ui/scenes';
import { mulberry32 } from './core/rng';

mountAtmosphere(document.body);
initPortraits(document.body);

const app = document.querySelector<HTMLDivElement>('#app');
if (app) {
  mountScenes(app);
  observeScenes();
}
installErrorHandlers(createContext(mulberry32((Date.now() >>> 0) || 1)));
