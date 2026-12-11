// Serveur Dekizone: The Final Battle (© 2026 lenouarrr18-cell) : sert le jeu (fichiers statiques) et gère les parties en WebSocket.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Room } from './room.js';
import { openStore } from './store.js';
import { Accounts } from './accounts.js';
import { TICK_RATE, MAX_HUMANS_PER_ROOM, DUEL_MAX_HUMANS } from '../shared/constants.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIR = path.resolve(__dirname, '../client');
const PORT = Number(process.env.PORT) || 3000;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.glb': 'model/gltf-binary',
  '.map': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
};

const rooms = new Map();
const store = await openStore();
const accounts = new Accounts(store);
console.log(`Comptes : stockage ${store.kind}${store.kind === 'fichier' ? ' (temporaire : ajoute DATABASE_URL pour une base permanente)' : ''}`);

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/health') {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('ok');
    return;
  }
  if (url.pathname.startsWith('/api/') && url.pathname !== '/api/rooms') {
    accounts.handle(req, res, url);
    return;
  }
  if (url.pathname === '/api/rooms') {
    const list = [...rooms.values()].filter((r) => !r.private).map((r) => ({ name: r.name, mode: r.mode, players: r.humanCount() }));
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(list));
    return;
  }
  let p;
  try { p = decodeURIComponent(url.pathname); } catch { res.writeHead(400); res.end(); return; }
  if (p === '/') p = '/index.html';
  const file = path.resolve(CLIENT_DIR, `.${p}`);
  if (!file.startsWith(CLIENT_DIR + path.sep)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    const ext = path.extname(file);
    res.writeHead(200, {
      'content-type': MIME[ext] ?? 'application/octet-stream',
      'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
    });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });

function roomName(raw) {
  return (raw || 'public').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 20) || 'public';
}

wss.on('connection', (ws, req) => {
  const url = new URL(req.url, 'http://localhost');
  const name = roomName(url.searchParams.get('room'));
  let room = rooms.get(name);
  if (!room) {
    room = new Room(name, url.searchParams.get('mode'), { private: url.searchParams.get('priv') === '1' });
    room.accounts = accounts;
    rooms.set(name, room);
  }
  const cap = room.duel && room.phase !== 'lobby' && !room.private ? DUEL_MAX_HUMANS : MAX_HUMANS_PER_ROOM;
  if (room.humanCount() >= cap) {
    ws.close(4000, room.duel ? 'Duel complet (4 joueurs max).' : 'Salle pleine (16 joueurs max).');
    return;
  }
  let player = null;
  let joining = false;
  let closed = false;
  ws.on('message', async (data) => {
    let msg;
    try { msg = JSON.parse(data); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    if (!player) {
      if (msg.t !== 'join' || joining) return;
      joining = true;
      let acc = null;
      if (msg.token) {
        try { acc = await accounts.fromToken(msg.token); } catch (e) { console.error('Session', e.message); }
        if (!acc) { ws.close(4001, 'Session expirée'); return; }
      }
      if (closed) return;
      if (!rooms.has(room.name)) rooms.set(room.name, room);
      if (acc) {
        const live = accounts.attach(acc, room.name, room.mode);
        player = room.addHuman(ws, live.name, 0, accounts.skinFor(live, msg.skin), live);
      } else {
        player = room.addHuman(ws, msg.name, msg.lvl, msg.skin);
      }
      return;
    }
    room.onMessage(player, msg);
  });
  ws.on('close', () => {
    closed = true;
    if (!player) return;
    room.removePlayer(player.id);
    if (player.account) accounts.detach(player.account);
  });
  ws.on('error', () => {});
});

let last = performance.now();
setInterval(() => {
  const t = performance.now();
  const dt = Math.min(0.1, (t - last) / 1000);
  last = t;
  for (const [name, room] of rooms) {
    if (room.humanCount() === 0) {
      if (t - room.emptySince > 60000) rooms.delete(name);
      continue;
    }
    room.update(dt);
  }
}, 1000 / TICK_RATE);

server.listen(PORT, () => {
  console.log(`Dekizone en ligne sur http://localhost:${PORT}`);
});
