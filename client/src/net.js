// Connexion WebSocket + synchronisation d'horloge avec le serveur.
export class Net {
  constructor(url, handlers) {
    this.handlers = handlers;
    this.offset = 0;
    this.rtt = 0;
    this.synced = false;
    this.ws = new WebSocket(url);
    this.ws.onopen = () => {
      handlers.open?.();
      this.ping();
      this.pingTimer = setInterval(() => this.ping(), 2000);
    };
    this.ws.onclose = (e) => {
      clearInterval(this.pingTimer);
      handlers.close?.(e);
    };
    this.ws.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'pong') return this.onPong(m);
      if (m.t === 'welcome' && !this.synced) this.offset = m.st - performance.now();
      handlers[m.t]?.(m);
    };
  }

  ping() { this.send({ t: 'ping', c: performance.now() }); }

  onPong(m) {
    const t = performance.now();
    const rtt = t - m.c;
    const est = m.s + rtt / 2 - t;
    if (!this.synced) { this.offset = est; this.rtt = rtt; this.synced = true; }
    else { this.offset += (est - this.offset) * 0.15; this.rtt += (rtt - this.rtt) * 0.2; }
  }

  serverNow() { return performance.now() + this.offset; }

  send(obj) {
    if (this.ws.readyState === 1) this.ws.send(JSON.stringify(obj));
  }

  close() { this.ws.close(); }
}
