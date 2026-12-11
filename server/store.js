// Stockage des comptes, sessions et amis.
// - Avec la variable DATABASE_URL : base PostgreSQL (permanente, ex. Neon gratuit).
// - Sans : fichier JSON local (pratique pour tester ; effacé à chaque redémarrage sur Render gratuit).
import fs from 'node:fs';
import path from 'node:path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS accounts (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  name_lower TEXT UNIQUE NOT NULL,
  pass TEXT NOT NULL,
  xp INTEGER NOT NULL DEFAULT 0,
  kills INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  skin INTEGER NOT NULL DEFAULT 0,
  daily JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS accounts_xp ON accounts (xp DESC);
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS rating INTEGER NOT NULL DEFAULT 1000;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS rgames INTEGER NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS rseason TEXT;
CREATE INDEX IF NOT EXISTS accounts_rating ON accounts (rseason, rating DESC);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS friends (
  a INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  b INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  PRIMARY KEY (a, b)
);
`;

const PUBLIC = (r) => r && ({
  id: r.id, name: r.name, xp: r.xp, kills: r.kills, wins: r.wins, skin: r.skin,
  daily: r.daily ?? null, pass: r.pass,
  rating: r.rating ?? 1000, rgames: r.rgames ?? 0, rseason: r.rseason ?? null,
});

class PgStore {
  constructor(url) {
    // « sslmode=require » est déjà traité comme une vérification complète du certificat :
    // on l'écrit explicitement pour garder ce comportement sûr et éviter l'avertissement de pg.
    this.url = /uselibpqcompat=/.test(url) ? url : url.replace(/sslmode=(prefer|require|verify-ca)\b/, 'sslmode=verify-full');
    this.kind = 'postgres';
  }
  async init() {
    const { default: pg } = await import('pg');
    this.pool = new pg.Pool({ connectionString: this.url, max: 5 });
    await this.pool.query(SCHEMA);
  }
  async q(sql, args) { return (await this.pool.query(sql, args)).rows; }
  async createAccount(name, pass, init) {
    const rows = await this.q(
      'INSERT INTO accounts (name, name_lower, pass, xp, kills, wins) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (name_lower) DO NOTHING RETURNING *',
      [name, name.toLowerCase(), pass, init.xp, init.kills, init.wins],
    );
    return PUBLIC(rows[0]) ?? null;
  }
  async byName(name) { return PUBLIC((await this.q('SELECT * FROM accounts WHERE name_lower = $1', [name.toLowerCase()]))[0]); }
  async byId(id) { return PUBLIC((await this.q('SELECT * FROM accounts WHERE id = $1', [id]))[0]); }
  async saveProgress(a) {
    await this.q(
      'UPDATE accounts SET xp = $2, kills = $3, wins = $4, skin = $5, daily = $6, rating = $7, rgames = $8, rseason = $9 WHERE id = $1',
      [a.id, a.xp, a.kills, a.wins, a.skin, JSON.stringify(a.daily ?? null), a.rating ?? 1000, a.rgames ?? 0, a.rseason ?? null],
    );
  }
  async top(n) { return (await this.q('SELECT * FROM accounts ORDER BY xp DESC, id ASC LIMIT $1', [n])).map(PUBLIC); }
  async topRated(n, season) {
    return (await this.q('SELECT * FROM accounts WHERE rseason = $1 AND rgames > 0 ORDER BY rating DESC, id ASC LIMIT $2', [season, n])).map(PUBLIC);
  }
  async rankOf(xp) { return Number((await this.q('SELECT COUNT(*) AS c FROM accounts WHERE xp > $1', [xp]))[0].c) + 1; }
  async createSession(hash, accountId, expires) {
    await this.q('INSERT INTO sessions (token_hash, account_id, expires_at) VALUES ($1, $2, $3)', [hash, accountId, new Date(expires)]);
    await this.q('DELETE FROM sessions WHERE expires_at < now()');
  }
  async session(hash) {
    const r = (await this.q('SELECT account_id FROM sessions WHERE token_hash = $1 AND expires_at > now()', [hash]))[0];
    return r ? r.account_id : null;
  }
  async deleteSession(hash) { await this.q('DELETE FROM sessions WHERE token_hash = $1', [hash]); }
  async addFriend(a, b) { await this.q('INSERT INTO friends (a, b) VALUES ($1, $2) ON CONFLICT DO NOTHING', [a, b]); }
  async removeFriend(a, b) { await this.q('DELETE FROM friends WHERE a = $1 AND b = $2', [a, b]); }
  async friendsOf(a) {
    const rows = await this.q(
      `SELECT acc.*, EXISTS (SELECT 1 FROM friends f2 WHERE f2.a = acc.id AND f2.b = $1) AS mutual
       FROM friends f JOIN accounts acc ON acc.id = f.b WHERE f.a = $1 ORDER BY acc.name_lower`,
      [a],
    );
    return rows.map((r) => ({ ...PUBLIC(r), mutual: r.mutual }));
  }
  async followersOf(a) {
    const rows = await this.q(
      `SELECT acc.* FROM friends f JOIN accounts acc ON acc.id = f.a
       WHERE f.b = $1 AND NOT EXISTS (SELECT 1 FROM friends f2 WHERE f2.a = $1 AND f2.b = f.a)`,
      [a],
    );
    return rows.map(PUBLIC);
  }
}

class FileStore {
  constructor(file) { this.file = file; this.kind = 'fichier'; }
  async init() {
    try { this.d = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { this.d = { nextId: 1, accounts: [], sessions: [], friends: [] }; }
  }
  flush() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFile(this.file, JSON.stringify(this.d), () => {});
    }, 500);
  }
  acc(id) { return this.d.accounts.find((a) => a.id === id); }
  async createAccount(name, pass, init) {
    if (this.d.accounts.some((a) => a.name_lower === name.toLowerCase())) return null;
    const a = { id: this.d.nextId++, name, name_lower: name.toLowerCase(), pass, xp: init.xp, kills: init.kills, wins: init.wins, skin: 0, daily: null };
    this.d.accounts.push(a);
    this.flush();
    return PUBLIC(a);
  }
  async byName(name) { return PUBLIC(this.d.accounts.find((a) => a.name_lower === name.toLowerCase())); }
  async byId(id) { return PUBLIC(this.acc(id)); }
  async saveProgress(a) {
    const r = this.acc(a.id);
    if (!r) return;
    Object.assign(r, { xp: a.xp, kills: a.kills, wins: a.wins, skin: a.skin, daily: a.daily ?? null, rating: a.rating ?? 1000, rgames: a.rgames ?? 0, rseason: a.rseason ?? null });
    this.flush();
  }
  async top(n) { return [...this.d.accounts].sort((x, y) => y.xp - x.xp || x.id - y.id).slice(0, n).map(PUBLIC); }
  async topRated(n, season) {
    return this.d.accounts.filter((a) => a.rseason === season && a.rgames > 0)
      .sort((x, y) => (y.rating ?? 1000) - (x.rating ?? 1000) || x.id - y.id).slice(0, n).map(PUBLIC);
  }
  async rankOf(xp) { return this.d.accounts.filter((a) => a.xp > xp).length + 1; }
  async createSession(hash, accountId, expires) {
    const now = Date.now();
    this.d.sessions = this.d.sessions.filter((s) => s.expires > now);
    this.d.sessions.push({ hash, accountId, expires });
    this.flush();
  }
  async session(hash) {
    const s = this.d.sessions.find((x) => x.hash === hash && x.expires > Date.now());
    return s ? s.accountId : null;
  }
  async deleteSession(hash) { this.d.sessions = this.d.sessions.filter((s) => s.hash !== hash); this.flush(); }
  async addFriend(a, b) {
    if (!this.d.friends.some((f) => f.a === a && f.b === b)) { this.d.friends.push({ a, b }); this.flush(); }
  }
  async removeFriend(a, b) { this.d.friends = this.d.friends.filter((f) => !(f.a === a && f.b === b)); this.flush(); }
  async friendsOf(a) {
    return this.d.friends.filter((f) => f.a === a).map((f) => ({
      ...PUBLIC(this.acc(f.b)),
      mutual: this.d.friends.some((g) => g.a === f.b && g.b === a),
    })).sort((x, y) => x.name.localeCompare(y.name));
  }
  async followersOf(a) {
    return this.d.friends
      .filter((f) => f.b === a && !this.d.friends.some((g) => g.a === a && g.b === f.a))
      .map((f) => PUBLIC(this.acc(f.a)));
  }
}

export async function openStore() {
  const url = process.env.DATABASE_URL;
  const store = url ? new PgStore(url) : new FileStore(process.env.DATA_FILE || path.resolve('data/store.json'));
  await store.init();
  return store;
}
