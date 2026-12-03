// Keyboard and mouse driving: WASD/arrows steer and pedal, Shift drifts, Space
// fires nitro; holding the mouse accelerates and steers toward the pointer.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.edges = new Set();
    this.mouse = { x: 0, y: 0, down: false, clicked: false };
    this.canvas = canvas;
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) this.edges.add(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
      this.mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
    });
    canvas.addEventListener('pointerdown', () => { this.mouse.down = true; this.mouse.clicked = true; });
    window.addEventListener('pointerup', () => { this.mouse.down = false; });
  }

  pressed(key) {
    return this.edges.has(key);
  }

  clearEdges() {
    this.edges.clear();
    this.mouse.clicked = false;
  }

  /** Driving controls for the player car this frame. */
  drive(carScreenX) {
    const k = this.keys;
    let steer = 0;
    let throttle = 0;
    let brake = 0;
    if (k.has('arrowleft') || k.has('a')) steer -= 1;
    if (k.has('arrowright') || k.has('d')) steer += 1;
    if (k.has('arrowup') || k.has('w')) throttle = 1;
    if (k.has('arrowdown') || k.has('s')) brake = 1;
    if (this.mouse.down) {
      throttle = 1;
      const offset = (this.mouse.x - carScreenX) / 150;
      steer = Math.max(-1, Math.min(1, offset));
    }
    return {
      steer,
      throttle,
      brake,
      drift: k.has('shift'),
      nitro: k.has(' '),
    };
  }
}
