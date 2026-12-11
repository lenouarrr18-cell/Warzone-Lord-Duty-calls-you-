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
      teamScore: $('team-score'), ts0: $('ts0'), ts1: $('ts1'), tsBar0: $('ts-bar0'), tsBar1: $('ts-bar1'),
      xpPop: $('xp-pop'), chatMenu: $('chat-menu'), armor: $('armor-bar'), armorFill: $('armor-fill'),
      downed: $('downed'), downedFill: $('downed-fill'), downedTxt: $('downed-txt'),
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
    const { me, game, roster, myId, winTribute, weapon, ping, teamMode, myTeam, teamNames, br } = s;
    // Trône
    const lord = game.l ? roster.get(game.l) : null;
    const capper = game.c ? roster.get(game.c) : null;
    const pct = Math.round(game.cp * 100);
    const ally = (p) => teamMode && p && p.team === myTeam;
    const who = (p) => (teamMode ? `${p.name} (${teamNames[p.team]})` : p.name);
    let label;
    if (game.ph === 'end') label = 'FIN DE LA MANCHE';
    else if (game.ct) label = '⚔ TRÔNE CONTESTÉ ⚔';
    else if (lord && game.c === game.l) {
      if (game.l === myId) label = '👑 TU ES LE SEIGNEUR — TIENS LE TRÔNE !';
      else if (ally(lord)) label = `👑 TON ÉQUIPE TIENT LE TRÔNE — PROTÈGE ${lord.name.toUpperCase()}`;
      else label = `👑 SEIGNEUR : ${who(lord)}`;
    } else if (capper) {
      if (game.c === myId) label = `CONQUÊTE DU TRÔNE… ${pct}%`;
      else if (ally(capper)) label = `TON ÉQUIPE PREND LE TRÔNE… ${pct}%`;
      else label = `${who(capper)} PREND LE TRÔNE… ${pct}%`;
    } else if (lord) label = `👑 SEIGNEUR : ${who(lord)}`;
    else label = 'LE TRÔNE EST LIBRE — VA AU CENTRE DE LA FORTERESSE';
    if (br) {
      // Battle Royale : survivants et zone à la place du trône.
      const [alive, , , , , , , shrinking, secs, phase] = br;
      const zoneTxt = shrinking ? `⚠ LA ZONE SE RESSERRE (${secs} s)` : phase === 0 ? `ZONE DANS ${secs} s` : `PROCHAINE ZONE DANS ${secs} s`;
      const lordTxt = lord ? ` · 👑 ${game.l === myId ? 'TU ES SEIGNEUR' : lord.name}` : '';
      label = game.ph === 'end' ? 'FIN DE LA FINAL BATTLE' : `🪂 ${alive} ${game.sq ? 'ESCOUADE' + (alive > 1 ? 'S' : '') : ''} EN VIE · ${zoneTxt}${lordTxt}`.replace('  ', ' ');
    }

    // Score des équipes
    this.set('teamMode', teamMode && !!game.ts, (v) => this.el.teamScore.classList.toggle('hidden', !v));
    if (teamMode && game.ts) {
      this.set('ts', game.ts.join(':'), () => {
        this.el.ts0.textContent = game.ts[0];
        this.el.ts1.textContent = game.ts[1];
        this.el.tsBar0.style.width = `${Math.min(100, (game.ts[0] / winTribute) * 100)}%`;
        this.el.tsBar1.style.width = `${Math.min(100, (game.ts[1] / winTribute) * 100)}%`;
      });
      this.set('myTeam', myTeam, (v) => {
        this.el.teamScore.dataset.mine = v;
      });
    }
    this.set('throne', label, (v) => { this.el.throneLabel.textContent = v; });
    const cpShown = br ? 0 : game.cp;
    this.set('cp', Math.round(cpShown * 200), () => { this.el.throneFill.style.width = `${cpShown * 100}%`; });
    this.set('cpColor', game.ct ? '#ff7a1a' : capper?.color ?? '#ffffff', (v) => { this.el.throneFill.style.background = v; });
    this.set('lordGlow', game.l === myId && game.ph === 'play', (v) => { this.el.lordGlow.classList.toggle('on', v); });

    // Classement (top 5 tribut)
    const sorted = [...roster.values()].sort((a, b) => b.tribute - a.tribute);
    const top = sorted.slice(0, 5);
    if (!top.some((p) => p.id === myId)) { const mine = roster.get(myId); if (mine) top.push(mine); }
    const lbKey = top.map((p) => `${p.id}:${p.tribute}:${p.id === game.l}:${p.level}`).join('|') + teamMode + !!br;
    this.set('lb', lbKey, () => {
      const title = br ? (game.sq ? 'ÉLIMINATIONS · la dernière escouade gagne' : 'ÉLIMINATIONS · le dernier debout gagne')
        : s.duel ? `⚔ DUEL DE SEIGNEURS · ${winTribute} pour gagner` : teamMode ? `TRIBUT D'ÉQUIPE · ${winTribute} pour gagner` : `TRIBUT · ${winTribute} pour gagner`;
      this.el.leaderboard.innerHTML = `<div class="lb-title">${title}</div>` + top.map((p) => `
        <div class="lb-row${p.id === myId ? ' me' : ''}">
          <span class="dot" style="background:${p.color}"></span>
          <span class="lb-name">${p.id === game.l ? '👑 ' : ''}${game.sq && p.team === myTeam && p.id !== myId ? '🔷 ' : ''}${p.bot ? '' : `<em>${p.level}</em> `}${esc(p.name)}${p.acc ? ' <span class="acc-tag">✓</span>' : ''}${p.bot ? ' <i>bot</i>' : ''}</span>
          <span class="lb-bar"><span style="width:${Math.min(100, (p.tribute / (teamMode ? winTribute / 3 : winTribute)) * 100)}%;background:${p.color}"></span></span>
          <span class="lb-val">${p.tribute}</span>
        </div>`).join('');
    });

    // Scoreboard complet
    this.el.scoreboard.classList.toggle('hidden', !s.showScore);
    if (s.showScore) {
      const sbKey = sorted.map((p) => `${p.id}:${p.kills}:${p.deaths}:${p.tribute}`).join('|');
      this.set('sb', sbKey, () => {
        this.el.scoreBody.innerHTML = sorted.map((p) => `
          <tr class="${p.id === myId ? 'me' : ''}"><td><span class="dot" style="background:${p.color}"></span>${p.id === game.l ? '👑 ' : ''}${p.bot ? '' : `<em>${p.level}</em> `}${esc(p.name)}${p.acc ? ' <span class="acc-tag">✓</span>' : ''}${p.bot ? ' <i>bot</i>' : ''}${teamMode ? ` <i>${esc(teamNames[p.team])}</i>` : ''}</td>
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
    // Armure (Final Battle) et état « à terre » (escouades).
    const ar = Math.round(me.armor ?? 0);
    this.set('armor', ar, (v) => {
      this.el.armor.classList.toggle('hidden', v <= 0);
      this.el.armorFill.style.width = `${v}%`;
    });
    this.set('downed', !!me.downed, (v) => this.el.downed.classList.toggle('hidden', !v));
    if (me.downed) {
      const rv = me.revive ?? 0;
      this.set('dfill', `${Math.round(me.hp)}:${rv}`, () => {
        this.el.downedFill.style.width = `${rv || Math.max(0, me.hp)}%`;
        this.el.downedFill.classList.toggle('rev', rv > 0);
        this.el.downedTxt.textContent = rv > 0 ? `⛑ Un coéquipier te relève… ${rv}%` : 'Rampe vers un coéquipier : il te relève en restant à côté de toi';
      });
    }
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

  xp(text) {
    const el = document.createElement('div');
    el.className = 'xp';
    el.textContent = text;
    this.el.xpPop.append(el);
    setTimeout(() => el.remove(), 1400);
  }

  chat(open) { this.el.chatMenu.classList.toggle('hidden', !open); }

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

  hideDeath() { this.el.death.classList.add('hidden'); this.hideKillcam(); }

  // v1.0 : carte de la killcam (nom du tueur, arme, distance, PV qu'il lui reste).
  killcam(name, weapon, dist, hp, head, color) {
    const el = document.getElementById('killcam');
    if (!el) return;
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    el.innerHTML = `<div class="kc-tag">KILLCAM</div><div class="kc-name" style="border-color:${esc(color)}">${esc(name)}</div>`
      + `<div class="kc-info"><span>🔫 ${esc(weapon)}</span><span>📏 ${dist} m</span><span>❤ ${hp} PV</span>${head ? '<span class="kc-head">🎯 Tête</span>' : ''}</div>`;
    el.classList.remove('hidden');
    this.el.death.classList.add('kc');
  }

  hideKillcam() {
    document.getElementById('killcam')?.classList.add('hidden');
    this.el.death.classList.remove('kc');
  }
}

export { esc };
