import '@fontsource/shrikhand/latin-400.css';
import '@fontsource-variable/familjen-grotesk/wght.css';
import './style.css';
import { sound } from './engine/audio';
import { games } from './games/registry';
import { mountHome } from './home';
import { mountPlay } from './play';

const app = document.getElementById('app')!;
let unmount = () => {};

/** #/ è la home, #/gioca/<gioco>/<modalità> la webcam; con /mouse in fondo si usa il cursore. */
function route(): void {
  unmount();
  const [, section, id, modeId, input] = location.hash.split('/');
  const game = section === 'gioca' ? games.find((g) => g.id === id) : undefined;
  const mode = game?.modes.find((m) => m.id === modeId) ?? game?.modes[0];
  document.title = game ? `${game.title}, AirGames` : 'AirGames';
  unmount = game && mode ? mountPlay(app, game, mode, input === 'mouse' ? 'mouse' : 'camera') : mountHome(app);
}

window.addEventListener('hashchange', route);
for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => sound.unlock());
route();
