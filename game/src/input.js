// Keyboard, mouse and touch input. Held keys steer; one-shot presses drive
// the screens; a click on a corridor becomes a click-to-walk target; a touch
// drag steers like a joystick.

export function createInput(canvas, onPress, onClickCell) {
  const held = new Set();
  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  };
  window.addEventListener('keydown', (e) => {
    if (KEYMAP[e.code]) { held.add(KEYMAP[e.code]); e.preventDefault(); }
    else if (e.code === 'Enter' || e.code === 'Space') { onPress('confirm'); e.preventDefault(); }
    else if (e.code === 'KeyP' || e.code === 'Escape') onPress('pause');
    else if (e.code === 'KeyR') onPress('restart');
    else if (e.code === 'Tab' || e.code === 'KeyM') { onPress(e.code === 'Tab' ? 'map' : 'mute'); e.preventDefault(); }
  });
  window.addEventListener('keyup', (e) => { if (KEYMAP[e.code]) held.delete(KEYMAP[e.code]); });
  window.addEventListener('blur', () => held.clear());

  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, y: e.clientY, moved: false };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 14) drag.moved = true;
    if (drag.moved && e.pointerType === 'touch') {
      held.clear();
      if (Math.abs(dx) > Math.abs(dy)) held.add(dx > 0 ? 'right' : 'left');
      else held.add(dy > 0 ? 'down' : 'up');
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (drag && !drag.moved) onClickCell(e.clientX, e.clientY);
    if (e.pointerType === 'touch') held.clear();
    drag = null;
  });

  return {
    direction() {
      return {
        x: (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0),
        y: (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0),
      };
    },
  };
}
