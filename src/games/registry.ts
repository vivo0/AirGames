import type { GameInfo } from './types';
import { dodgeball } from './dodgeball';
import { macedonia } from './macedonia';
import { pompieri } from './pompieri';
import { portiere } from './portiere';
import { testate } from './testate';

/** Per aggiungere un gioco: crea la sua cartella e mettilo in questa lista. */
export const games: GameInfo[] = [macedonia, dodgeball, portiere, testate, pompieri];
