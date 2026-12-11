// Défis du jour en mode invité (gardés dans le navigateur). Avec un compte, c'est le serveur qui compte.
import { dailyList, trackDaily, today } from '../../shared/progression.js';

const KEY = 'lf_daily';

export class Daily {
  constructor() { this.load(); }
  load() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* rien */ }
    this.state = saved?.date === today() ? saved : { date: today(), progress: [0, 0, 0] };
    this.date = this.state.date;
    this.list = dailyList(this.date);
    this.progress = this.state.progress;
  }
  track(ev, n = 1) {
    const done = trackDaily(this.state, ev, n);
    this.date = this.state.date;
    this.list = dailyList(this.date);
    this.progress = this.state.progress;
    try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch { /* rien */ }
    return done;
  }
}
