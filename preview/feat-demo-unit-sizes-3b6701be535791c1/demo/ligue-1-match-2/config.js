import { app as full, league } from '../ligue-1/config.js';
import { createFootballMatchApp } from '../league/football.js';

export const app = createFootballMatchApp({ full, statusRow: false, league });
