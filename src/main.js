import { Game } from './game.js';
const g = new Game(); window.G = g; g.boot().catch(e => g.ui ? g.ui.fail(e) : (document.getElementById('pct').textContent = 'Could not load', document.getElementById('why').textContent = 'This browser has no WebGL 2, which the game needs.'));
