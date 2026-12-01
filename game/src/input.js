// Keyboard and mouse: keys held, keys pressed since a step last read them, and the mouse in the
// view's logical units with its button edges.
const CAPTURED = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab']);
const newMouse = () => ({ x: 640, y: 360, down: false, pressed: false, rightPressed: false, consumed: false, idle: 99 });

/** `toLogical(clientX, clientY)` maps a mouse position on the page into view units. */
export function createInput(canvas, toLogical) {
  const held = new Set();
  const pressed = new Set();
  const mouse = newMouse();
  const place = (e) => Object.assign(mouse, toLogical(e.clientX, e.clientY), { idle: 0 });
  window.addEventListener('keydown', (e) => {
    if (CAPTURED.has(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    held.add(e.code);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => {
    held.clear();
    mouse.down = false;
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) mouse.down = false;
  });
  canvas.addEventListener('mousemove', place);
  canvas.addEventListener('mousedown', (e) => {
    place(e);
    if (e.button === 0) Object.assign(mouse, { down: true, pressed: true, consumed: false });
    else if (e.button === 2) mouse.rightPressed = true;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  return {
    mouse,
    down: (code) => held.has(code),
    pressed: (code) => pressed.has(code),
    /** Forgets this frame's presses once a step (or a screen) has read them. */
    endFrame() {
      pressed.clear();
      mouse.pressed = mouse.rightPressed = false;
    },
  };
}

/** An input that holds nothing: for the title's backdrop and fast-forwarding. */
export function idleInput() {
  return { mouse: newMouse(), down: () => false, pressed: () => false, endFrame() {} };
}
