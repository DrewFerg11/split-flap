import { app as full, league } from '../serie-a/config.js';
import { createFootballMatchApp } from '../league/football.js';

export const app = createFootballMatchApp({ full, statusRow: false, league });
