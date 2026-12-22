import './core/core.css';
import { Game } from './core/game';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const root = document.getElementById('ui') as HTMLElement;

function webglOk() { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } }

if (!webglOk()) {
  root.innerHTML = '<p class="no-webgl">This lecture needs WebGL 2. Try a current version of Chrome, Edge, Firefox or Safari with hardware acceleration on.</p>';
} else {
  const game = new Game(canvas, root);
  if (import.meta.env.DEV || location.search.includes('debug')) (window as unknown as { __half: unknown }).__half = game.debug();
  void game.run();
}
