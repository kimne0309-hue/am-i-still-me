/**
 * Entry point: bootstraps AppContext, background layers, and the scene manager.
 */
import './styles/base.css';
import './styles/screens.css';
import { mountAtmosphere } from './render/atmosphere';
import { initPortraits } from './ui/portraits';

mountAtmosphere(document.body);
initPortraits(document.body);

const app = document.querySelector<HTMLDivElement>('#app');
if (app) {
  app.innerHTML = '<p>Am I Still Me?</p>';
}
