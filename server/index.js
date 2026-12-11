// Serveur Warzon Lord : Duty calls you : sert le jeu (fichiers statiques) et gère les parties en WebSocket.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Room } from './room.js';
import { TICK_RATE, MAX_HUMANS_PER_ROOM } from '../shared/constants.js';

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
  '.map': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
};

const rooms = new Map();

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/health') {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('ok');
    return;
  }
  if (url.pathname === '/api/rooms') {
    const list = [...rooms.values()].map((r) => ({ name: r.name, mode: r.mode, players: r.humanCount() }));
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
  if (!room) { room = new Room(name, url.searchParams.get('mode')); rooms.set(name, room); }
  if (room.humanCount() >= MAX_HUMANS_PER_ROOM) {
    ws.close(4000, 'Salle pleine');
    return;
  }
  let player = null;
  ws.on('message', (data) => {
    let msg;
    try { msg = JSON.parse(data); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    if (!player) {
      if (msg.t === 'join') player = room.addHuman(ws, msg.name, msg.lvl, msg.skin);
      return;
    }
    room.onMessage(player, msg);
  });
  ws.on('close', () => { if (player) room.removePlayer(player.id); });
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
  console.log(`Warzon Lord en ligne sur http://localhost:${PORT}`);
});
