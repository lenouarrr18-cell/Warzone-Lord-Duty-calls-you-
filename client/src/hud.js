// Interface en jeu (DOM) : trône, classement, vie, munitions, fil des éliminations.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class Hud {
  constructor() {
    this.el = {
      hud: $('hud'), throneLabel: $('throne-label'), throneFill: $('throne-fill'),
      leaderboard: $('leaderboard'), killfeed: $('killfeed'), banner: $('banner'),
      hpFill: $('hp-fill'), hpText: $('hp-text'), weaponName: $('weapon-name'), ammo: $('ammo'),
      vignette: $('vignette'), hitmarker: $('hitmarker'), scope: $('scope'), crosshair: $('crosshair'),
      death: $('death'), deathTitle: $('death-title'), deathSub: $('death-sub'),
      scoreboard: $('scoreboard'), scoreBody: $('score-body'), lordGlow: $('lord-glow'), ping: $('ping'),
      nades: $('nades'), powers: $('powers'), pStrike: $('p-strike'), pRadar: $('p-radar'),
      dmgdir: $('dmgdir'), tStrike: $('t-strike'), tRadar: $('t-radar'), tNade: $('t-nade'),
    };
    this.cache = {};
    this.bannerTimer = null;
    this.hitTimer = null;
    this.hurtLevel = 0;
  }

  set(key, value, fn) {
    if (this.cache[key] === value) return;
    this.cache[key] = value;
    fn(value);
  }

  update(dt, s) {
    const { me, game, roster, myId, winTribute, weapon, ping } = s;
    // Trône
    const lord = game.l ? roster.get(game.l) : null;
    const capper = game.c ? roster.get(game.c) : null;
    let label;
    if (game.ph === 'end') label = 'FIN DE LA MANCHE';
    else if (game.ct) label = '⚔ TRÔNE CONTESTÉ ⚔';
    else if (lord && game.c === game.l) label = game.l === myId ? '👑 TU ES LE SEIGNEUR — TIENS LE TRÔNE !' : `👑 SEIGNEUR : ${lord.name}`;
    else if (capper) label = game.c === myId ? `CONQUÊTE DU TRÔNE… ${Math.round(game.cp * 100)}%` : `${capper.name} PREND LE TRÔNE… ${Math.round(game.cp * 100)}%`;
    else if (lord) label = `👑 SEIGNEUR : ${lord.name}`;
    else label = 'LE TRÔNE EST LIBRE — VA AU CENTRE DE LA FORTERESSE';
    this.set('throne', label, (v) => { this.el.throneLabel.textContent = v; });
    this.set('cp', Math.round(game.cp * 200), () => { this.el.throneFill.style.width = `${game.cp * 100}%`; });
    this.set('cpColor', game.ct ? '#ff7a1a' : capper?.color ?? '#ffffff', (v) => { this.el.throneFill.style.background = v; });
    this.set('lordGlow', game.l === myId && game.ph === 'play', (v) => { this.el.lordGlow.classList.toggle('on', v); });

    // Classement (top 5 tribut)
    const sorted = [...roster.values()].sort((a, b) => b.tribute - a.tribute);
    const top = sorted.slice(0, 5);
    if (!top.some((p) => p.id === myId)) { const mine = roster.get(myId); if (mine) top.push(mine); }
    const lbKey = top.map((p) => `${p.id}:${p.tribute}:${p.id === game.l}`).join('|');
    this.set('lb', lbKey, () => {
      this.el.leaderboard.innerHTML = `<div class="lb-title">TRIBUT · ${winTribute} pour gagner</div>` + top.map((p) => `
        <div class="lb-row${p.id === myId ? ' me' : ''}">
          <span class="dot" style="background:${p.color}"></span>
          <span class="lb-name">${p.id === game.l ? '👑 ' : ''}${esc(p.name)}${p.bot ? ' <i>bot</i>' : ''}</span>
          <span class="lb-bar"><span style="width:${Math.min(100, (p.tribute / winTribute) * 100)}%;background:${p.color}"></span></span>
          <span class="lb-val">${p.tribute}</span>
        </div>`).join('');
    });

    // Scoreboard complet
    this.el.scoreboard.classList.toggle('hidden', !s.showScore);
    if (s.showScore) {
      const sbKey = sorted.map((p) => `${p.id}:${p.kills}:${p.deaths}:${p.tribute}`).join('|');
      this.set('sb', sbKey, () => {
        this.el.scoreBody.innerHTML = sorted.map((p) => `
          <tr class="${p.id === myId ? 'me' : ''}"><td><span class="dot" style="background:${p.color}"></span>${p.id === game.l ? '👑 ' : ''}${esc(p.name)}${p.bot ? ' <i>bot</i>' : ''}</td>
          <td>${p.kills}</td><td>${p.deaths}</td><td>${p.tribute}</td></tr>`).join('');
      });
    }

    // Vie et munitions
    this.set('hp', me.hp, (v) => {
      this.el.hpFill.style.width = `${Math.max(0, v)}%`;
      this.el.hpFill.style.background = v > 50 ? '#4cd964' : v > 25 ? '#ffcc00' : '#ff3b30';
      this.el.hpText.textContent = Math.max(0, Math.round(v));
    });
    this.set('wname', weapon.name, (v) => { this.el.weaponName.textContent = v; });
    const ammoTxt = s.reloading ? 'RECHARGE…' : `${me.ammo[weapon.id]} / ${weapon.mag}`;
    this.set('ammo', ammoTxt, (v) => {
      this.el.ammo.textContent = v;
      this.el.ammo.classList.toggle('low', !s.reloading && me.ammo[weapon.id] <= Math.ceil(weapon.mag * 0.2));
    });
    this.set('ping', ping, (v) => { this.el.ping.textContent = `${v} ms`; });

    // Grenades et pouvoirs du Seigneur
    this.set('nades', s.nades, (v) => {
      this.el.nades.textContent = `💣 ${v}`;
      this.el.tNade.dataset.n = v;
      this.el.tNade.classList.toggle('off', v <= 0);
    });
    this.set('lordUI', s.lord, (v) => {
      this.el.powers.classList.toggle('hidden', !v);
      this.el.tStrike.classList.toggle('hidden', !v);
      this.el.tRadar.classList.toggle('hidden', !v);
    });
    if (s.lord) {
      this.set('strikeIn', s.strikeIn, (v) => {
        this.el.pStrike.textContent = v ? `${v}s` : 'PRÊTE';
        this.el.pStrike.classList.toggle('ready', !v);
        this.el.tStrike.dataset.cd = v || '';
        this.el.tStrike.classList.toggle('off', !!v);
      });
      this.set('radarIn', s.radarIn, (v) => {
        this.el.pRadar.textContent = v ? `${v}s` : 'PRÊT';
        this.el.pRadar.classList.toggle('ready', !v);
        this.el.tRadar.dataset.cd = v || '';
        this.el.tRadar.classList.toggle('off', !!v);
      });
    }

    // Lunette
    this.set('scope', s.scoped, (v) => {
      this.el.scope.classList.toggle('hidden', !v);
      this.el.crosshair.classList.toggle('hidden', v);
    });
    this.set('spread', Math.round(s.spread * 1000), (v) => {
      this.el.crosshair.style.setProperty('--gap', `${6 + v * 0.6}px`);
    });

    // Vignette de dégâts
    this.hurtLevel = Math.max(0, this.hurtLevel - dt * 1.5);
    const low = me.alive && me.hp < 35 ? 0.35 : 0;
    this.el.vignette.style.opacity = Math.max(this.hurtLevel, low).toFixed(2);
  }

  hurt() { this.hurtLevel = Math.min(0.9, this.hurtLevel + 0.45); }

  // Arc rouge autour du viseur indiquant d'où viennent les tirs (angle en radians, sens horaire).
  damageDir(angle) {
    const el = this.el.dmgdir;
    el.style.transform = `rotate(${angle}rad)`;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  hitmarker(head, kill) {
    const el = this.el.hitmarker;
    el.className = `show${head ? ' head' : ''}${kill ? ' kill' : ''}`;
    clearTimeout(this.hitTimer);
    this.hitTimer = setTimeout(() => { el.className = ''; }, kill ? 350 : 150);
  }

  feed(html) {
    const row = document.createElement('div');
    row.className = 'feed-row';
    row.innerHTML = html;
    this.el.killfeed.prepend(row);
    while (this.el.killfeed.children.length > 5) this.el.killfeed.lastChild.remove();
    setTimeout(() => row.remove(), 6000);
  }

  banner(text, kind = '') {
    const el = this.el.banner;
    el.textContent = text;
    el.className = `show ${kind}`;
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => { el.className = ''; }, 3000);
  }

  showDeath(title, sub) {
    this.el.deathTitle.textContent = title;
    this.el.deathSub.textContent = sub;
    this.el.death.classList.remove('hidden');
  }

  hideDeath() { this.el.death.classList.add('hidden'); }
}

export { esc };
