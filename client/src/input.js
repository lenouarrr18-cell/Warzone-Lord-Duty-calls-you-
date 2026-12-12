// Entrées unifiées : clavier/souris (PC) et commandes tactiles (mobile).
// e.code = touche physique : ZQSD sur AZERTY et WASD sur QWERTY marchent tous les deux.
export class Input {
  constructor(canvas, touchLayer, isTouch) {
    this.canvas = canvas;
    this.isTouch = isTouch;
    this.keys = new Set();
    this.lookX = 0;
    this.lookY = 0;
    this.mouseFire = false;
    this.mouseAim = false;
    this.pressed = new Set(); // actions ponctuelles
    // État tactile
    this.joy = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
    this.lookTouch = { id: null, x: 0, y: 0 };
    this.fireTouch = { id: null, x: 0, y: 0 };
    this.touchAim = false;
    this.touchScore = false;
    this.touchCrouch = false;
    this.enabled = false;

    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (['Tab', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) {
        if (e.code === 'KeyR') this.pressed.add('reload');
        if (e.code === 'Digit1') this.pressed.add('w0');
        if (e.code === 'Digit2') this.pressed.add('w1');
        if (e.code === 'Digit3') this.pressed.add('w2');
        if (e.code === 'Digit4') this.pressed.add('w3');
        if (e.code === 'Digit5') this.pressed.add('w4');
        if (e.code === 'Digit6') this.pressed.add('w5');
        if (e.code === 'KeyT') this.pressed.add('chat');
        if (e.code === 'KeyC') this.pressed.add('crouch');
        if (e.code === 'KeyB') this.pressed.add('mark');
        if (e.code === 'KeyG') this.pressed.add('nade');
        if (e.code === 'KeyF') this.pressed.add('strike');
        if (e.code === 'KeyV') this.pressed.add('radar');
        if (e.code === 'KeyP') this.pressed.add('view');
        if (e.code === 'KeyE') this.pressed.add('veh');
        if (e.code === 'Space') this.pressed.add('jump');
      }
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.mouseFire = false; this.mouseAim = false; });

    // Certains navigateurs envoient un énorme saut de souris juste après le verrouillage : on l'ignore.
    let lockedAt = 0;
    document.addEventListener('pointerlockchange', () => { lockedAt = performance.now(); });
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== canvas) return;
      if (performance.now() - lockedAt < 150 || Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.lookX += e.movementX;
      this.lookY += e.movementY;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (document.pointerLockElement !== canvas) return;
      if (e.button === 0) { this.mouseFire = true; this.pressed.add('fire'); }
      if (e.button === 2) this.mouseAim = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseFire = false;
      if (e.button === 2) this.mouseAim = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => {
      if (document.pointerLockElement === canvas) this.pressed.add('swap');
      e.preventDefault();
    }, { passive: false });

    if (touchLayer) this.bindTouch(touchLayer);
  }

  bindTouch(layer) {
    this.joyBase = layer.querySelector('#joy-base');
    this.joyKnob = layer.querySelector('#joy-knob');
    const opts = { passive: false };
    layer.addEventListener('touchstart', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) this.touchStart(t);
    }, opts);
    layer.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) this.touchMove(t);
    }, opts);
    const end = (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) this.touchEnd(t);
    };
    layer.addEventListener('touchend', end, opts);
    layer.addEventListener('touchcancel', end, opts);
  }

  touchStart(t) {
    const btn = t.target.closest?.('.tbtn');
    if (btn) {
      const a = btn.dataset.a;
      btn.classList.add('down');
      if (a === 'fire') {
        this.fireTouch = { id: t.identifier, x: t.clientX, y: t.clientY, el: btn };
        this.pressed.add('fire');
      } else if (a === 'aim') this.touchAim = !this.touchAim;
      else if (a === 'score') this.touchScore = !this.touchScore;
      else if (a === 'crouch') { this.pressed.add('crouch'); this.touchCrouch = !this.touchCrouch; btn.classList.toggle('on', this.touchCrouch); }
      else this.pressed.add(a);
      if (a !== 'fire') setTimeout(() => btn.classList.remove('down'), 120);
      return;
    }
    if (t.clientX < window.innerWidth * 0.42 && this.joy.id === null) {
      this.joy = { id: t.identifier, ox: t.clientX, oy: t.clientY, x: 0, y: 0 };
      if (this.joyBase) {
        this.joyBase.style.left = `${t.clientX}px`;
        this.joyBase.style.top = `${t.clientY}px`;
        this.joyBase.classList.add('active');
      }
      return;
    }
    if (this.lookTouch.id === null) this.lookTouch = { id: t.identifier, x: t.clientX, y: t.clientY };
  }

  touchMove(t) {
    if (t.identifier === this.joy.id) {
      const R = 60;
      let dx = t.clientX - this.joy.ox;
      let dy = t.clientY - this.joy.oy;
      const len = Math.hypot(dx, dy);
      if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R; }
      this.joy.x = dx / R;
      this.joy.y = dy / R;
      if (this.joyKnob) this.joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    } else if (t.identifier === this.lookTouch.id) {
      this.lookX += (t.clientX - this.lookTouch.x) * 2.2;
      this.lookY += (t.clientY - this.lookTouch.y) * 2.2;
      this.lookTouch.x = t.clientX; this.lookTouch.y = t.clientY;
    } else if (t.identifier === this.fireTouch.id) {
      // On peut viser en glissant le doigt sur le bouton de tir.
      this.lookX += (t.clientX - this.fireTouch.x) * 2.2;
      this.lookY += (t.clientY - this.fireTouch.y) * 2.2;
      this.fireTouch.x = t.clientX; this.fireTouch.y = t.clientY;
    }
  }

  touchEnd(t) {
    if (t.identifier === this.joy.id) {
      this.joy = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
      if (this.joyKnob) this.joyKnob.style.transform = '';
      if (this.joyBase) this.joyBase.classList.remove('active');
    } else if (t.identifier === this.lookTouch.id) {
      this.lookTouch = { id: null, x: 0, y: 0 };
    } else if (t.identifier === this.fireTouch.id) {
      this.fireTouch.el?.classList.remove('down');
      this.fireTouch = { id: null, x: 0, y: 0 };
    }
  }

  poll() {
    const k = this.keys;
    let moveX = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
    let moveY = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0);
    let sprint = k.has('ShiftLeft') || k.has('ShiftRight');
    if (this.joy.id !== null) {
      moveX = this.joy.x;
      moveY = -this.joy.y;
      sprint = Math.hypot(this.joy.x, this.joy.y) > 0.92 && moveY > 0.6;
    }
    const out = {
      moveX, moveY, sprint,
      lookX: this.lookX, lookY: this.lookY,
      fire: this.mouseFire || this.fireTouch.id !== null,
      firePressed: this.pressed.has('fire'),
      aim: this.mouseAim || this.touchAim,
      jump: this.pressed.has('jump') || k.has('Space'),
      reload: this.pressed.has('reload'),
      swap: this.pressed.has('swap'),
      weapon: [0, 1, 2, 3, 4, 5].find((i) => this.pressed.has(`w${i}`)) ?? -1,
      chat: this.pressed.has('chat'),
      crouch: k.has('KeyC') || this.touchCrouch,
      crouchPressed: this.pressed.has('crouch'),
      mark: this.pressed.has('mark'),
      nade: this.pressed.has('nade'),
      strike: this.pressed.has('strike'),
      radar: this.pressed.has('radar'),
      view: this.pressed.has('view'),
      veh: this.pressed.has('veh'),
      touchLook: this.lookTouch.id !== null || this.fireTouch.id !== null,
      moving: this.joy.id !== null,
      score: k.has('Tab') || this.touchScore,
    };
    this.lookX = 0;
    this.lookY = 0;
    this.pressed.clear();
    return out;
  }

  resetAim() { this.touchAim = false; }
}
