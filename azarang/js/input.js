// Touch: floating joystick on the left half, camera drag on the right half, action buttons.
// Keyboard: WASD/arrows, Space jump, F bite, E breath, C/Shift sneak, Q/R interact.
export const input = {
  mx: 0, my: 0, camDX: 0, camDY: 0,
  jump: false, bite: false, breath: false, breathHeld: false, sneak: false, act: false,
  enabled: true,
};
const keys = {};
let joyId = null, joyX = 0, joyY = 0, camId = null, camLX = 0, camLY = 0;
let joyEl, knobEl;

export function consumeEdges() { input.jump = input.bite = input.breath = input.act = false; input.camDX = input.camDY = 0; }

export function setupInput(stage) {
  joyEl = document.getElementById('joy');
  knobEl = document.getElementById('knob');
  const R = 52;
  stage.addEventListener('pointerdown', e => {
    if (!input.enabled) return;
    if (e.target.closest('.btn,.modal,.topbtn,#ctxbtns')) return;
    if (e.clientX < innerWidth * 0.45 && joyId === null && e.pointerType !== 'mouse') {
      joyId = e.pointerId; joyX = e.clientX; joyY = e.clientY;
      joyEl.style.left = (joyX - 60) + 'px'; joyEl.style.top = (joyY - 60) + 'px'; joyEl.classList.add('on');
      knobEl.style.transform = 'translate(0px,0px)';
    } else if (camId === null) {
      camId = e.pointerId; camLX = e.clientX; camLY = e.clientY;
    }
  });
  addEventListener('pointermove', e => {
    if (e.pointerId === joyId) {
      let dx = e.clientX - joyX, dy = e.clientY - joyY; const l = Math.hypot(dx, dy);
      if (l > R) { dx *= R / l; dy *= R / l; }
      knobEl.style.transform = `translate(${dx}px,${dy}px)`;
      input.mx = dx / R; input.my = -dy / R;
    } else if (e.pointerId === camId) {
      input.camDX += e.clientX - camLX; input.camDY += e.clientY - camLY; camLX = e.clientX; camLY = e.clientY;
    }
  });
  const up = e => {
    if (e.pointerId === joyId) { joyId = null; input.mx = input.my = 0; joyEl.classList.remove('on'); }
    if (e.pointerId === camId) camId = null;
  };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);

  const bind = (id, down, upFn) => {
    const el = document.getElementById(id); if (!el) return;
    el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); el.classList.add('down'); down(); });
    const u = e => { el.classList.remove('down'); upFn && upFn(); };
    el.addEventListener('pointerup', u); el.addEventListener('pointerleave', u); el.addEventListener('pointercancel', u);
  };
  bind('b-jump', () => input.jump = true);
  bind('b-bite', () => input.bite = true);
  bind('b-breath', () => { input.breath = true; input.breathHeld = true; }, () => input.breathHeld = false);
  bind('b-sneak', () => { input.sneak = !input.sneak; document.getElementById('b-sneak').classList.toggle('active', input.sneak); });

  addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    keys[e.code] = true;
    if (e.code === 'Space') { input.jump = true; e.preventDefault(); }
    if (e.code === 'KeyF' || e.code === 'KeyJ') input.bite = true;
    if (e.code === 'KeyE' || e.code === 'KeyK') { input.breath = true; input.breathHeld = true; }
    if (e.code === 'KeyC' || e.code === 'ShiftLeft') { input.sneak = !input.sneak; document.getElementById('b-sneak')?.classList.toggle('active', input.sneak); }
    if (e.code === 'KeyQ' || e.code === 'KeyR') input.act = true;
  });
  addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyE' || e.code === 'KeyK') input.breathHeld = false; });
}

export function pollKeys() {
  if (joyId !== null) return;
  let x = 0, y = 0;
  if (keys.KeyW || keys.ArrowUp) y += 1; if (keys.KeyS || keys.ArrowDown) y -= 1;
  if (keys.KeyD || keys.ArrowRight) x += 1; if (keys.KeyA || keys.ArrowLeft) x -= 1;
  const l = Math.hypot(x, y) || 1; input.mx = x / l; input.my = y / l;
}

export function resetInput() { joyId = camId = null; input.mx = input.my = 0; joyEl && joyEl.classList.remove('on'); input.breathHeld = false; consumeEdges(); }
