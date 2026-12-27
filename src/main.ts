import './ui/styles.css';
import { Game } from './game/Game';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
const uiRoot = document.getElementById('ui-layer');
const vignette = document.getElementById('atmosphere-vignette');

if (!canvas || !uiRoot || !vignette) {
  throw new Error('DAY SCHOLAR failed to initialize: required DOM elements missing.');
}

const game = new Game(canvas, uiRoot, vignette);

window.addEventListener('beforeunload', () => {
  game.dispose();
});
