// Comptes joueurs : inscription, connexion, classement mondial, amis, et XP comptée par le serveur.
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { levelInfo, XP, trackDaily, dailyList, today, season, tierOf, RATING_START } from '../shared/progression.js';
import { SKINS } from '../shared/constants.js';

const scrypt = promisify(crypto.scrypt);
const SESSION_DAYS = 90;
const IMPORT_CAP = 20000; // XP d'invité qu'on peut reprendre en créant son compte
const NAME_RE = /^[A-Za-z0-9_\-À-ÖØ-öø-ÿ]{3,16}$/;

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

async function hashPass(pw) {
  const salt = crypto.randomBytes(16);
  const h = await scrypt(pw, salt, 32);
  return `s1$${salt.toString('hex')}$${h.toString('hex')}`;
}
async function checkPass(pw, stored) {
  const [, saltHex, hashHex] = String(stored).split('$');
  if (!saltHex || !hashHex) return false;
  const h = await scrypt(pw, Buffer.from(saltHex, 'hex'), 32);
  return crypto.timingSafeEqual(h, Buffer.from(hashHex, 'hex'));
}

// Limite simple anti-force brute : N essais par IP sur une fenêtre de temps.
const hits = new Map();
function limited(ip, max = 20, windowMs = 10 * 60 * 1000) {
  const t = Date.now();
  const arr = (hits.get(ip) ?? []).filter((x) => x > t - windowMs);
  arr.push(t);
  hits.set(ip, arr);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((x) => x > t - windowMs)) hits.delete(k);
  return arr.length > max;
}

// Nouvelle saison classée (chaque mois) : la cote se rapproche de moitié de 1000.
function ensureSeason(a) {
  const s = season();
  if (a.rseason === s) return;
  if (a.rseason) a.rating = Math.round(RATING_START + ((a.rating ?? RATING_START) - RATING_START) / 2);
  else a.rating = a.rating ?? RATING_START;
  a.rgames = 0;
  a.rseason = s;
}

function publicProfile(a, extra = {}) {
  const info = levelInfo(a.xp);
  const daily = a.daily?.date === today() ? a.daily : { date: today(), progress: [0, 0, 0] };
  const fresh = a.rseason !== season();
  const rating = fresh ? Math.round(RATING_START + ((a.rating ?? RATING_START) - RATING_START) / (a.rseason ? 2 : 1)) : a.rating;
  const tier = tierOf(rating);
  return {
    name: a.name, xp: a.xp, kills: a.kills, wins: a.wins, skin: a.skin,
    level: info.level, title: info.title, daily,
    rating, rgames: fresh ? 0 : a.rgames ?? 0, tier: tier.name, tierIcon: tier.icon, tierNext: tier.next, season: season(),
    ...extra,
  };
}

export class Accounts {
  constructor(store) {
    this.store = store;
    this.online = new Map(); // id du compte -> { room, mode, live }
    this.dirty = new Set();
    setInterval(() => this.flushAll(), 10000).unref?.();
  }

  async newSession(accountId) {
    const token = crypto.randomBytes(32).toString('base64url');
    await this.store.createSession(sha(token), accountId, Date.now() + SESSION_DAYS * 86400000);
    return token;
  }

  async fromToken(token) {
    if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
    const id = await this.store.session(sha(token));
    if (!id) return null;
    return this.online.get(id)?.live ?? this.store.byId(id);
  }

  // ---------- En jeu ----------
  attach(acc, room, mode) {
    const prev = this.online.get(acc.id);
    const live = prev?.live ?? acc;
    this.online.set(acc.id, { room, mode, live, count: (prev?.count ?? 0) + 1 });
    return live;
  }
  detach(acc) {
    const o = this.online.get(acc.id);
    if (!o) return;
    o.count--;
    this.save(o.live);
    if (o.count <= 0) this.online.delete(acc.id);
    this.flushAll();
  }
  save(acc) { this.dirty.add(acc); }
  async flushAll() {
    const list = [...this.dirty];
    this.dirty.clear();
    for (const a of list) {
      try { await this.store.saveProgress(a); } catch (e) { console.error('Sauvegarde du compte impossible :', e.message); this.dirty.add(a); }
    }
  }

  // Ajoute de l'XP (et fait avancer les défis) ; renvoie le message à envoyer au joueur.
  reward(acc, events) {
    const before = levelInfo(acc.xp).level;
    let gained = 0;
    const lines = [];
    const challenges = [];
    if (!acc.daily || acc.daily.date !== today()) acc.daily = { date: today(), progress: [0, 0, 0] };
    for (const [ev, why] of events) {
      if (XP[ev]) { acc.xp += XP[ev]; gained += XP[ev]; lines.push([XP[ev], why]); }
      if (ev === 'kill') acc.kills++;
      if (ev === 'win') acc.wins++;
      for (const c of trackDaily(acc.daily, ev)) {
        acc.xp += c.xp;
        gained += c.xp;
        challenges.push({ text: c.text, xp: c.xp });
      }
    }
    if (!gained && !events.length) return null;
    this.save(acc);
    const after = levelInfo(acc.xp).level;
    return { t: 'xp', lines, challenges, up: after > before ? after : 0, profile: publicProfile(acc) };
  }

  // Duel de Seigneurs : variation de cote après une partie classée.
  rate(acc, delta) {
    ensureSeason(acc);
    const before = tierOf(acc.rating);
    acc.rating = Math.max(0, acc.rating + delta);
    acc.rgames = (acc.rgames ?? 0) + 1;
    this.save(acc);
    const after = tierOf(acc.rating);
    return {
      t: 'rank', delta, rating: acc.rating, tier: after.name, icon: after.icon, next: after.next,
      up: after.index > before.index ? 1 : after.index < before.index ? -1 : 0, profile: publicProfile(acc),
    };
  }
  ratingOf(acc) { ensureSeason(acc); return acc.rating; }

  skinFor(acc, wanted) {
    const lvl = levelInfo(acc.xp).level;
    const s = Math.floor(Number(wanted) || 0);
    if (SKINS[s] && SKINS[s].lvl <= lvl) acc.skin = s;
    return acc.skin;
  }

  // ---------- API HTTP ----------
  async handle(req, res, url) {
    const send = (code, obj) => {
      res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify(obj));
    };
    const ip = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0].trim();
    const auth = async () => {
      const h = String(req.headers.authorization ?? '');
      return h.startsWith('Bearer ') ? this.fromToken(h.slice(7)) : null;
    };
    const body = () => new Promise((resolve) => {
      let data = '';
      req.on('data', (c) => { data += c; if (data.length > 4096) req.destroy(); });
      req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch { resolve({}); } });
      req.on('error', () => resolve({}));
    });
    const p = url.pathname;
    try {
      if (p === '/api/register' && req.method === 'POST') {
        if (limited(ip, 8)) return send(429, { error: 'Trop d\'essais, réessaie dans quelques minutes.' });
        const b = await body();
        const name = String(b.name ?? '').trim();
        const pw = String(b.password ?? '');
        if (!NAME_RE.test(name)) return send(400, { error: 'Pseudo : 3 à 16 caractères (lettres, chiffres, _ ou -).' });
        if (pw.length < 6 || pw.length > 100) return send(400, { error: 'Mot de passe : au moins 6 caractères.' });
        const imp = b.import ?? {};
        const clamp = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
        const init = { xp: clamp(imp.xp, IMPORT_CAP), kills: clamp(imp.kills, 2000), wins: clamp(imp.wins, 200) };
        const acc = await this.store.createAccount(name, await hashPass(pw), init);
        if (!acc) return send(409, { error: 'Ce pseudo est déjà pris.' });
        return send(200, { token: await this.newSession(acc.id), profile: publicProfile(acc) });
      }
      if (p === '/api/login' && req.method === 'POST') {
        if (limited(ip)) return send(429, { error: 'Trop d\'essais, réessaie dans quelques minutes.' });
        const b = await body();
        const acc = await this.store.byName(String(b.name ?? '').trim().slice(0, 16));
        if (!acc || !(await checkPass(String(b.password ?? '').slice(0, 100), acc.pass))) return send(401, { error: 'Pseudo ou mot de passe incorrect.' });
        const live = this.online.get(acc.id)?.live ?? acc;
        return send(200, { token: await this.newSession(acc.id), profile: publicProfile(live) });
      }
      if (p === '/api/logout' && req.method === 'POST') {
        const h = String(req.headers.authorization ?? '');
        if (h.startsWith('Bearer ')) await this.store.deleteSession(sha(h.slice(7)));
        return send(200, { ok: true });
      }
      if (p === '/api/me') {
        const acc = await auth();
        if (!acc) return send(401, { error: 'Session expirée.' });
        return send(200, { profile: publicProfile(acc, { rank: await this.store.rankOf(acc.xp) }) });
      }
      if (p === '/api/leaderboard' && url.searchParams.get('kind') === 'ranked') {
        await this.flushAll();
        const top = await this.store.topRated(50, season());
        return send(200, {
          season: season(),
          list: top.map((a) => {
            const t = tierOf(a.rating);
            return { name: a.name, rating: a.rating, games: a.rgames, tier: t.name, icon: t.icon, level: levelInfo(a.xp).level, online: this.online.has(a.id) };
          }),
        });
      }
      if (p === '/api/leaderboard') {
        await this.flushAll();
        const top = await this.store.top(50);
        return send(200, {
          list: top.map((a) => {
            const i = levelInfo(a.xp);
            return { name: a.name, xp: a.xp, kills: a.kills, wins: a.wins, level: i.level, title: i.title, online: this.online.has(a.id) };
          }),
        });
      }
      if (p === '/api/friends') {
        const acc = await auth();
        if (!acc) return send(401, { error: 'Connecte-toi pour voir tes amis.' });
        const list = (await this.store.friendsOf(acc.id)).map((f) => {
          const o = f.mutual ? this.online.get(f.id) : null;
          const i = levelInfo(o?.live.xp ?? f.xp);
          return { name: f.name, level: i.level, title: i.title, mutual: f.mutual, online: !!o, room: o?.room ?? null, mode: o?.mode ?? null };
        });
        const requests = (await this.store.followersOf(acc.id)).map((f) => f.name);
        return send(200, { list, requests });
      }
      if ((p === '/api/friends/add' || p === '/api/friends/remove') && req.method === 'POST') {
        const acc = await auth();
        if (!acc) return send(401, { error: 'Connecte-toi d\'abord.' });
        if (limited(`f${acc.id}`, 60)) return send(429, { error: 'Doucement !' });
        const b = await body();
        const other = await this.store.byName(String(b.name ?? '').trim().slice(0, 16));
        if (!other) return send(404, { error: 'Aucun joueur avec ce pseudo.' });
        if (other.id === acc.id) return send(400, { error: 'Tu ne peux pas t\'ajouter toi-même 😄' });
        if (p.endsWith('add')) await this.store.addFriend(acc.id, other.id);
        else await this.store.removeFriend(acc.id, other.id);
        return send(200, { ok: true });
      }
      if (p === '/api/daily') return send(200, { date: today(), list: dailyList() });
      return send(404, { error: 'Inconnu' });
    } catch (e) {
      console.error('API', p, e);
      return send(500, { error: 'Erreur du serveur, réessaie.' });
    }
  }
}
