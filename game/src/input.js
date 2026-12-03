// Keyboard + pointer input, normalised to {steer, throttle, brake, handbrake} in [-1,1] or bool.
// Also provides a one-shot `action` boolean for the UI (start/pause/restart).

export function createInput(canvas) {
  const state = {
    steer: 0,
    throttle: false,
    brake: false,
    handbrake: false,
    action: false,   // single-frame press of Space / Enter / click
    paused: false,   // toggle from P / Escape
    mouse: { x: 0, y: 0, down: false },
  };

  const keyMap = {
    ArrowLeft:  'steerLeft',
    ArrowRight: 'steerRight',
    KeyA:       'steerLeft',
    KeyD:       'steerRight',
    ArrowUp:    'throttle',
    KeyW:       'throttle',
    ArrowDown:  'brake',
    KeyS:       'brake',
    Space:      'action',
    Enter:      'action',
    ShiftLeft:  'handbrake',
    ShiftRight: 'handbrake',
    KeyP:       'pauseToggle',
    Escape:     'pauseToggle',
  };

  const pressed = new Set();

  function onKey(e, down) {
    const code = e.code;
    if (!keyMap[code]) return;
    if (down) {
      pressed.add(code);
    } else {
      pressed.delete(code);
    }
    // Space/Enter are one-shot; we'll fire `action` once per press.
    if ((code === 'Space' || code === 'Enter') && down) state.action = true;
    if ((code === 'KeyP' || code === 'Escape') && down) state.paused = !state.paused;
    e.preventDefault();
  }

  canvas.addEventListener('keydown', e => onKey(e, true));
  canvas.addEventListener('keyup',   e => onKey(e, false));

  // Pointer: click = action, drag = steer (optional, feels nice on trackpads).
  canvas.addEventListener('pointerdown', e => {
    state.mouse.down = true;
    state.mouse.x = e.clientX;
    state.mouse.y = e.clientY;
    state.action = true;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    state.mouse.x = e.clientX;
    state.mouse.y = e.clientY;
  });
  canvas.addEventListener('pointerup', e => {
    state.mouse.down = false;
    canvas.releasePointerCapture(e.pointerId);
  });
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  // Prevent the page from scrolling on arrow keys.
  window.addEventListener('keydown', e => {
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) {
      e.preventDefault();
    }
  }, { passive: false });

  /** Call once per frame: builds the control object and clears one-shots. */
  function poll() {
    state.steer = 0;
    if (pressed.has('ArrowLeft') || pressed.has('KeyA')) state.steer -= 1;
    if (pressed.has('ArrowRight') || pressed.has('KeyD')) state.steer += 1;
    state.throttle = pressed.has('ArrowUp') || pressed.has('KeyW');
    state.brake = pressed.has('ArrowDown') || pressed.has('KeyS');
    state.handbrake = pressed.has('ShiftLeft') || pressed.has('ShiftRight');
    // Mouse steer when dragging: gentle, overrides keyboard if mouse is down.
    if (state.mouse.down) {
      const rect = canvas.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const dx = (state.mouse.x - cx) / (rect.width / 2);
      state.steer = clamp(dx, -1, 1);
    }

    const out = {
      steer: state.steer,
      throttle: state.throttle,
      brake: state.brake,
      handbrake: state.handbrake,
      action: state.action,
      paused: state.paused,
    };
    state.action = false; // one-shot
    return out;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  return { poll };
}
