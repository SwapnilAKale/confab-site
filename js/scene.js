// The 3D scene: Confab's cursor, and the laptop it turns out to belong to.

import * as T from './three.bundle.js';
import { BADGE } from './story.js';
import { drawScreen, deskColour, W, H } from './screen.js';

const AMBER = new T.Color('#ffba3d');
const CORAL = new T.Color('#ff6261');

const SCREEN_W = 3;
const SCREEN_H = 1.875;
const SCREEN_Y = 1.07;
const LEAN = 0.27;
const HINGE_Z = -1.08;

const LOOKS = {
  dark: {
    body: '#7c80a3',
    deck: '#3a3d5c',
    key: '#1c1e36',
    legend: '#d9dbf3',
    bezel: '#0a0b16',
    you: '#ffb23a',
    agent: '#6ee3ce',
    other: '#7d80a6',
    additive: true,
    env: 0.6,
    shadow: 0.55
  },
  light: {
    body: '#d3d7ea',
    deck: '#c3c8e0',
    key: '#fbfbff',
    legend: '#2a2d52',
    bezel: '#15172b',
    you: '#f08a12',
    agent: '#0d8f8c',
    other: '#9094b4',
    additive: false,
    env: 1.05,
    shadow: 0.2
  }
};

const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (x) => x * x * (3 - 2 * x);

// A round tube along any line of points, rebuilt every frame.
class Tube {
  constructor(points, sides, material, alpha = false) {
    this.n = points;
    this.s = sides;
    this.alpha = alpha;
    const count = points * (sides + 1);
    this.pos = new Float32Array(count * 3);
    this.nor = new Float32Array(count * 3);
    this.col = new Float32Array(count * (alpha ? 4 : 3));
    const index = [];
    for (let i = 0; i < points - 1; i++) {
      for (let j = 0; j < sides; j++) {
        const a = i * (sides + 1) + j;
        const b = a + sides + 1;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    const g = new T.BufferGeometry();
    const attr = (name, array, size) => {
      const at = new T.BufferAttribute(array, size);
      at.setUsage(T.DynamicDrawUsage);
      g.setAttribute(name, at);
      return at;
    };
    this.attrs = [
      attr('position', this.pos, 3),
      attr('normal', this.nor, 3),
      attr('color', this.col, alpha ? 4 : 3)
    ];
    g.setIndex(index);
    this.mesh = new T.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.path = Array.from({ length: points }, () => new T.Vector3());
    this.tan = new T.Vector3();
    this.a = new T.Vector3();
    this.b = new T.Vector3();
  }

  // place(i, u, vector) sets each point; width(u) and colour(u, rgba) describe the tube there.
  update(place, width, colour, side) {
    const { n, s, path, tan, a, b } = this;
    for (let i = 0; i < n; i++) place(i, i / (n - 1), path[i]);
    const rgba = [1, 1, 1, 1];
    const step = this.alpha ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      tan.subVectors(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)]).normalize();
      a.crossVectors(tan, side).normalize();
      b.crossVectors(tan, a).normalize();
      const r = width(u);
      colour(u, rgba);
      for (let j = 0; j <= s; j++) {
        const th = (j / s) * Math.PI * 2;
        const c = Math.cos(th);
        const d = Math.sin(th);
        const v = i * (s + 1) + j;
        const nx = a.x * c + b.x * d;
        const ny = a.y * c + b.y * d;
        const nz = a.z * c + b.z * d;
        this.nor[v * 3] = nx;
        this.nor[v * 3 + 1] = ny;
        this.nor[v * 3 + 2] = nz;
        this.pos[v * 3] = path[i].x + nx * r;
        this.pos[v * 3 + 1] = path[i].y + ny * r;
        this.pos[v * 3 + 2] = path[i].z + nz * r;
        for (let k = 0; k < step; k++) this.col[v * step + k] = rgba[k];
      }
    }
    for (const at of this.attrs) at.needsUpdate = true;
  }
}

function roundedSlab(w, d, h, r, bevel) {
  const s = new T.Shape();
  const x = -w / 2;
  const y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return new T.ExtrudeGeometry(s, {
    depth: h - bevel * 2,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 4,
    curveSegments: 8
  });
}

const ROWS = [
  ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=', ['Back', 2]],
  [['Tab', 1.5], ...'QWERTYUIOP[]', ['\\', 1.5]],
  [['Caps', 1.75], ...'ASDFGHJKL;\'', ['Enter', 2.25]],
  [['Shift', 2.25], ...'ZXCVBNM,./', ['Shift ', 2.75]],
  [['Ctrl', 1.35], ['Fn', 1], ['Win', 1], ['Alt', 1.15], ['', 5.5], ['Alt ', 1.15], ['Ctrl ', 1.1], ['<', 0.92], ['v', 0.92], ['>', 0.91]]
];

function glowTexture(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [at, col] of stops) g.addColorStop(at, col);
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 256);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

// Where the camera looks from in each part of the page. h and w are how much of the scene must fit.
const VIEWS = {
  speak: { look: [0, 0.5, -0.35], from: [0.4, 1.0, 1.85], h: 3.15, w: 4.0 },
  paste: { look: [-0.35, 0.78, -1.15], from: [-0.2, 0.42, 1.5], h: 1.75, w: 2.65 },
  reply: { look: [0, 0.72, -0.5], from: [-0.6, 0.5, 1.85], h: 2.9, w: 3.8 },
  try: { look: [0, 0.66, -0.35], from: [-0.3, 0.82, 1.85], h: 2.9, w: 3.95 }
};

export class ConfabScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.toneMapping = T.NeutralToneMapping;
    this.renderer.setClearColor(0, 0);
    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(30, 1, 0.02, 60);
    this.time = 0;
    this.level = 0.4; // how strongly the cursor is "speaking"
    this.pointer = new T.Vector2();
    this.drift = new T.Vector2();
    this.screenKey = '';
    this.cursorPx = { x: 418, y: 852 };
    this.icon = new Image();
    this.icon.onload = () => (this.screenKey = '');
    this.icon.src = new URL('../img/confab-icon.png', import.meta.url).href;
    this.light();
    this.laptop();
    this.cursor();
    this.spin = this.caret.quaternion.clone(); // how far the visitor has turned the cursor
    this.spinSpeed = new T.Vector2(); // radians a second, across and down
    this.held = false;
    this.waves();
    this.setTheme('dark');
    this.resize();
  }

  light() {
    const room = new T.Scene();
    const panel = (x, y, z, w, h, colour, power) => {
      const m = new T.Mesh(
        new T.PlaneGeometry(w, h),
        new T.MeshBasicMaterial({ color: new T.Color(colour).multiplyScalar(power), side: T.DoubleSide })
      );
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      room.add(m);
    };
    room.add(
      new T.Mesh(
        new T.SphereGeometry(20, 16, 12),
        new T.MeshBasicMaterial({ color: '#43455c', side: T.BackSide })
      )
    );
    panel(0, 9, 2, 10, 5, '#ffffff', 7);
    panel(-9, 3, 5, 4, 8, '#ffd9a8', 5);
    panel(9, 4, 2, 3, 9, '#b9c6ff', 6);
    panel(0, 2, 10, 9, 1.2, '#ffffff', 4);
    const pm = new T.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(room, 0.03).texture;
    pm.dispose();

    this.sun = new T.DirectionalLight('#ffffff', 1.4);
    this.sun.position.set(-3, 6, 4);
    this.scene.add(this.sun);
    // the screen's light on the keyboard, in the colour of the badge
    this.spill = new T.PointLight('#ffffff', 0, 4, 1.2);
    this.spill.position.set(0, 0.8, -0.75);
    this.scene.add(this.spill);
  }

  laptop() {
    this.mat = {
      body: new T.MeshStandardMaterial({ metalness: 0.7, roughness: 0.42 }),
      deck: new T.MeshStandardMaterial({ metalness: 0.6, roughness: 0.5 }),
      key: new T.MeshStandardMaterial({ metalness: 0.05, roughness: 0.55 }),
      bezel: new T.MeshStandardMaterial({ metalness: 0.2, roughness: 0.3 })
    };
    const add = (geometry, material, parent = this.scene) => {
      const m = new T.Mesh(geometry, material);
      parent.add(m);
      return m;
    };

    const base = add(roundedSlab(3.25, 2.2, 0.11, 0.14, 0.03), this.mat.body);
    base.rotation.x = -Math.PI / 2;
    base.position.set(0, -0.11, 0);

    const well = add(roundedSlab(2.96, 1.06, 0.012, 0.05, 0.004), this.mat.deck);
    well.rotation.x = -Math.PI / 2;
    well.position.set(0, -0.004, -0.4);
    const pad = add(roundedSlab(1.15, 0.72, 0.01, 0.06, 0.004), this.mat.deck);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(0, -0.006, 0.62);

    this.keys = {};
    const unit = 0.1925;
    this.legends = [];
    ROWS.forEach((row, r) => {
      let x = (-15 * unit) / 2;
      for (const entry of row) {
        const [name, wide] = Array.isArray(entry) ? entry : [entry, 1];
        const group = new T.Group();
        const w = wide * unit - 0.022;
        const d = unit - 0.022;
        const cap = add(roundedSlab(w, d, 0.04, 0.024, 0.008), this.mat.key, group);
        cap.rotation.x = -Math.PI / 2;
        group.position.set(x + (wide * unit) / 2, 0.008, -0.79 + r * unit);
        this.scene.add(group);
        x += wide * unit;
        if (name) {
          const face = add(new T.PlaneGeometry(w, d), null, group);
          face.rotation.x = -Math.PI / 2;
          face.position.y = 0.0445;
          this.legends.push({ face, name: name.trim(), w, d });
        }
        this.keys[name] = { group, cap, down: 0, own: null };
      }
    });

    // lid, hinged at the back edge
    this.lid = new T.Group();
    this.lid.position.set(0, -0.02, HINGE_Z);
    this.lid.rotation.x = -LEAN;
    this.scene.add(this.lid);
    const back = add(roundedSlab(3.25, 2.14, 0.06, 0.13, 0.02), this.mat.body, this.lid);
    back.position.set(0, 1.07, -0.045);
    const bezel = add(roundedSlab(3.19, 2.08, 0.012, 0.11, 0.004), this.mat.bezel, this.lid);
    bezel.position.set(0, 1.07, 0.01);

    this.page = document.createElement('canvas');
    this.page.width = W;
    this.page.height = H;
    this.ctx = this.page.getContext('2d');
    this.picture = new T.CanvasTexture(this.page);
    this.picture.colorSpace = T.SRGBColorSpace;
    this.picture.generateMipmaps = true;
    this.picture.minFilter = T.LinearMipmapLinearFilter;
    this.picture.anisotropy = 8;
    const glass = add(
      new T.PlaneGeometry(SCREEN_W, SCREEN_H),
      new T.MeshBasicMaterial({ map: this.picture, toneMapped: false }),
      this.lid
    );
    glass.position.set(0, SCREEN_Y, 0.0235);

    // In the opening shot this hides the edges of the screen, so there is only the cursor.
    this.veil = add(
      new T.PlaneGeometry(9, 9),
      new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }),
      this.lid
    );
    this.veil.position.set(0, SCREEN_Y, 0.025);

    this.lens = add(
      new T.CircleGeometry(0.014, 20),
      new T.MeshBasicMaterial({ color: '#3a3d55', toneMapped: false }),
      this.lid
    );
    this.lens.position.set(0, 2.06, 0.0245);

    // soft shadow on the desk
    this.shadow = add(
      new T.PlaneGeometry(5.2, 3.7),
      new T.MeshBasicMaterial({
        map: glowTexture([
          [0, 'rgba(10,12,50,1)'],
          [0.5, 'rgba(10,12,50,.6)'],
          [1, 'rgba(10,12,50,0)']
        ]),
        transparent: true,
        depthWrite: false
      })
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.set(0, -0.125, 0.1);
  }

  cursor() {
    this.ink = new T.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.28,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.12
    });
    this.caret = new T.Group();
    this.lid.add(this.caret);
    this.stem = new Tube(150, 20, this.ink);
    this.caret.add(this.stem.mesh);
    for (const [y, colour] of [
      [0.45, AMBER],
      [-0.45, CORAL]
    ]) {
      const g = new T.CapsuleGeometry(0.052, 0.4, 10, 24);
      const n = g.attributes.position.count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) colour.toArray(col, i * 3);
      g.setAttribute('color', new T.BufferAttribute(col, 3));
      const bar = new T.Mesh(g, this.ink);
      bar.rotation.z = Math.PI / 2;
      bar.position.y = y;
      this.caret.add(bar);
    }
    this.halo = new T.Mesh(
      new T.PlaneGeometry(0.42, 0.42),
      new T.MeshBasicMaterial({
        map: glowTexture([
          [0, 'rgba(255,140,80,.55)'],
          [0.35, 'rgba(255,120,90,.2)'],
          [1, 'rgba(255,120,90,0)']
        ]),
        transparent: true,
        depthWrite: false,
        toneMapped: false
      })
    );
    this.halo.renderOrder = 1;
    this.lid.add(this.halo);
  }

  waves() {
    const make = (count) => {
      const material = new T.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        toneMapped: false
      });
      const strands = Array.from({ length: count }, () => new Tube(130, 4, material, true));
      const group = new T.Group();
      strands.forEach((s) => group.add(s.mesh));
      group.renderOrder = 3;
      this.scene.add(group);
      return { material, strands, group, from: new T.Vector3(), to: new T.Vector3(), bend: new T.Vector3() };
    };
    this.you = make(14);
    this.agent = make(14);
    this.other = make(8);
  }

  setTheme(name) {
    this.theme = name;
    const look = (this.look = LOOKS[name]);
    this.veil.material.color.set(deskColour(name));
    this.mat.body.color.set(look.body);
    this.mat.deck.color.set(look.deck);
    this.mat.key.color.set(look.key);
    this.mat.bezel.color.set(look.bezel);
    this.scene.environmentIntensity = look.env;
    this.shadow.material.opacity = look.shadow;
    for (const w of [this.you, this.agent, this.other]) {
      w.material.blending = look.additive ? T.AdditiveBlending : T.NormalBlending;
      w.material.needsUpdate = true;
    }
    this.you.colour = new T.Color(look.you);
    this.agent.colour = new T.Color(look.agent);
    this.other.colour = new T.Color(look.other);
    this.halo.material.blending = look.additive ? T.AdditiveBlending : T.NormalBlending;
    this.halo.material.needsUpdate = true;
    for (const k of Object.values(this.keys)) {
      k.own?.dispose();
      k.own = null;
      k.cap.material = this.mat.key;
    }
    for (const { face, name, w, d } of this.legends) {
      const c = document.createElement('canvas');
      c.height = 96;
      c.width = Math.round((96 * w) / d);
      const x = c.getContext('2d', { willReadFrequently: true });
      x.fillStyle = look.legend;
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.font = `600 ${name.length > 1 ? 34 : 46}px "Segoe UI", system-ui, sans-serif`;
      x.fillText(name, c.width / 2, 50);
      const map = new T.CanvasTexture(c);
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 8;
      face.material?.map?.dispose();
      face.material?.dispose();
      face.material = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
    }
    this.screenKey = '';
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.vw = w;
    this.vh = h;
    this.tall = w <= 800 || w <= h;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.tall ? 2 : 1.75));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.unitPx = 0;
  }

  caretLocal(px, out) {
    return out.set(
      (px.x / W - 0.5) * SCREEN_W,
      SCREEN_Y + (0.5 - px.y / H) * SCREEN_H,
      0.045
    );
  }

  // Camera position, target and where the target sits in the window (0..1).
  view(name) {
    const tan = Math.tan((15 * Math.PI) / 180);
    if (name === 'hero') {
      const target = this.lid.localToWorld(this.caretLocal({ x: 418, y: 852 }, new T.Vector3()));
      const normal = new T.Vector3(0, 0, 1).applyQuaternion(this.lid.quaternion);
      const tall = this.tall ? 0.5 : 0.235;
      const d = tall / 2 / tan;
      return {
        pos: target.clone().addScaledVector(normal, d),
        look: target,
        cx: this.tall ? 0.5 : 0.8,
        cy: this.tall ? 0.25 : 0.5
      };
    }
    // on phones the close-up becomes the whole laptop, so it stays clear of the words
    const v = this.tall && name === 'paste' ? { ...VIEWS.reply, from: [-0.2, 0.6, 1.85] } : VIEWS[name];
    const look = new T.Vector3(...v.look);
    const dir = new T.Vector3(...v.from).normalize();
    const roomX = this.tall ? 1 : 0.6;
    const roomY = this.tall ? 0.45 : 0.92;
    const d = Math.max(v.h / roomY, v.w / (this.camera.aspect * roomX)) / 2 / tan;
    return {
      pos: look.clone().addScaledVector(dir, d),
      look,
      cx: this.tall ? 0.5 : 0.7,
      cy: this.tall ? (name === 'try' ? 0.24 : 0.28) : 0.5
    };
  }

  // Is this point of the window on the big cursor? Only true in the opening shot.
  onCursor(x, y, slack = 0) {
    if (!(this.back < 0.3)) return false;
    const box = this.canvas.getBoundingClientRect();
    const at = (px, py, pz = 0) => {
      const p = this.caret.localToWorld(new T.Vector3(px, py, pz)).project(this.camera);
      return [box.left + ((p.x + 1) / 2) * this.vw, box.top + ((1 - p.y) / 2) * this.vh];
    };
    const perUnit = Math.hypot(...at(0, 0.45).map((v, i) => v - at(0, -0.45)[i])) / 0.9;
    this.unitPx = Math.max(this.unitPx ?? 0, perUnit);
    const parts = [
      [at(-0.2, 0.45), at(0.2, 0.45), 0.06],
      [at(-0.2, -0.45), at(0.2, -0.45), 0.06],
      [at(0, 0.45), at(0, -0.45), 0.11]
    ];
    return parts.some(([a, b, r]) => {
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const k = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1));
      return Math.hypot(x - a[0] - dx * k, y - a[1] - dy * k) < r * this.unitPx + slack;
    });
  }

  // Turn the big cursor as seen from the camera: across and down, in radians.
  turn(across, down) {
    const angle = Math.hypot(across, down);
    if (!angle) return;
    const axis = new T.Vector3(down / angle, across / angle, 0).applyQuaternion(this.camera.quaternion);
    this.spin.premultiply(this.spin.clone().setFromAxisAngle(axis, angle)).normalize();
  }

  // After letting go: keep turning, slow down, stop.
  coast(dt) {
    const speed = this.spinSpeed.length();
    if (this.held || !speed) return;
    this.turn(this.spinSpeed.x * dt, this.spinSpeed.y * dt);
    const next = Math.max(0, speed * Math.exp(-dt * 0.8) - dt * 0.25);
    this.spinSpeed.multiplyScalar(next / speed);
  }

  drawWave(w, amount, reach = 1) {
    w.group.visible = amount > 0.01;
    if (!w.group.visible) return;
    const { from, to, bend, colour, strands } = w;
    const time = this.time;
    const along = new T.Vector3().subVectors(to, from);
    const length = along.length();
    const face = new T.Vector3().subVectors(this.camera.position, to).normalize();
    const up = new T.Vector3().crossVectors(face, along).normalize();
    const n = strands.length;
    const dist = this.camera.position.distanceTo(to);
    strands.forEach((strand, k) => {
      const f = n > 1 ? k / (n - 1) : 0;
      const phase = f * 1.5;
      strand.update(
        (i, u, p) => {
          const a = 1 - u;
          p.set(0, 0, 0)
            .addScaledVector(from, a * a)
            .addScaledVector(bend, 2 * a * u)
            .addScaledVector(to, u * u);
          // wide where the voice starts, gathered where it arrives
          const env = Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.1)) * (1 - u * 0.55);
          const talk =
            Math.sin(u * 17 - time * 7 * w.way + phase) * 0.7 +
            Math.sin(u * 29 - time * 11 * w.way + phase * 2.1) * 0.26 * (0.6 + 0.4 * Math.sin(time * 5));
          p.addScaledVector(up, talk * env * amount * length * 0.085 * (1 - f * 1.7));
        },
        () => dist * (0.0011 - f * 0.0005) * (this.look.additive ? 1 : 0.72),
        (u, c) => {
          c[0] = colour.r;
          c[1] = colour.g;
          c[2] = colour.b;
          const cut = reach < 1 ? clamp((reach - u) / 0.22) : 1;
          c[3] = amount * cut * smooth(clamp(u / 0.2)) * smooth(clamp((1 - u) / 0.04)) * (1 - f * 0.55);
        },
        face
      );
    });
  }

  /* frame: { a, b, k } camera views and the mix between them,
     state: what the laptop shows, back: 0 at the opening shot, 1 once the laptop is in view */
  render(dt, frame) {
    const { state, back, still } = frame;
    if (!still) this.time += dt;
    const time = this.time;

    // keys
    for (const [name, key] of Object.entries(this.keys)) {
      const want = state.keys.includes(name) ? 1 : 0;
      if (!want && key.down < 0.001) continue;
      key.down = still ? want : lerp(key.down, want, 1 - Math.exp(-dt * 26));
      key.group.position.y = 0.008 - key.down * 0.022;
      if (!key.own) {
        key.own = this.mat.key.clone();
        key.own.emissive.set(this.theme === 'dark' ? '#f0641c' : '#ffa42e');
        key.cap.material = key.own;
      }
      key.own.emissiveIntensity = key.down * (this.theme === 'dark' ? 0.85 : 0.6);
    }

    // screen
    const id = JSON.stringify([state, Math.round(back * 60)]);
    if (id !== this.screenKey) {
      this.screenKey = id;
      const icon = this.icon.complete && this.icon.naturalWidth ? this.icon : null;
      this.cursorPx = drawScreen(this.ctx, state, this.theme, smooth(clamp((back - 0.08) / 0.5)), icon);
      this.picture.needsUpdate = true;
    }
    this.lens.material.color.set(state.cam ? '#5dff9b' : '#3a3d55');

    const colour = state.badge ? BADGE[state.badge][1] : '#8088c8';
    this.spill.color.lerp(new T.Color(colour), still ? 1 : 1 - Math.exp(-dt * 8));
    this.spill.intensity = (state.badge ? 2.6 : 0.6) * back;

    this.veil.material.opacity = 1 - smooth(clamp(back / 0.3));
    this.veil.visible = back < 0.3;

    // cursor
    const at = this.caretLocal(this.cursorPx, new T.Vector3());
    if (back > 0.05 && !still) this.caret.position.lerp(at, 1 - Math.exp(-dt * 18));
    else this.caret.position.copy(at);
    const size = lerp(0.15, 0.125, back);
    this.caret.scale.setScalar(size);
    this.drift.lerp(this.pointer, still ? 0 : 1 - Math.exp(-dt * 5));
    this.caret.rotation.set(
      lerp(this.drift.y * 0.22, 0, back),
      lerp(-0.42 + this.drift.x * 0.45, 0, back),
      0
    );
    this.back = back;
    if (still || back >= 1) this.spinSpeed.set(0, 0);
    if (back >= 1) this.spin.set(0, 0, 0, 1);
    this.coast(dt);
    if (this.spin.w < 1) {
      // it faces front again by the time it is the cursor on the laptop
      const lid = this.lid.getWorldQuaternion(this.spin.clone());
      const turned = this.spin.clone().set(0, 0, 0, 1).slerp(this.spin, 1 - smooth(back));
      this.caret.quaternion.premultiply(lid.clone().invert().multiply(turned).multiply(lid));
    }
    this.caret.position.z = lerp(0.1, 0.035, back);
    this.halo.position.set(this.caret.position.x, this.caret.position.y, 0.026);
    this.halo.material.opacity = lerp(this.theme === 'dark' ? 0.8 : 0.45, 0, smooth(clamp(back * 2)));

    const talk = Math.max(this.level, state.you);
    this.talk = still ? 0.5 : lerp(this.talk ?? talk, talk, 1 - Math.exp(-dt * 9));
    const beat = 0.75 + 0.25 * Math.sin(time * 7.3) * Math.sin(time * 4.1);
    const loud = this.talk * beat;
    const tint = new T.Color();
    this.stem.update(
      (i, u, p) => {
        const y = u * 2 - 1;
        const env = Math.pow(Math.max(0, Math.cos((y * Math.PI) / 2)), 1.6);
        const x =
          (Math.sin(y * 7.4 - time * 5.2) * 0.88 + Math.sin(y * 11 + time * 7.3) * 0.14) *
          env *
          (0.03 + loud * 0.085);
        p.set(x, -y * 0.45, 0);
      },
      (u) => 0.043 - 0.012 * smooth(clamp((Math.abs(u - 0.5) - 0.455) / 0.045)),
      (u, c) => {
        tint.lerpColors(AMBER, CORAL, u);
        c[0] = tint.r;
        c[1] = tint.g;
        c[2] = tint.b;
      },
      new T.Vector3(0, 0, 1)
    );

    // camera
    const a = this.view(frame.a);
    const b = this.view(frame.b);
    const k = frame.k;
    // from the opening shot, travel evenly in scale rather than distance
    const pull = frame.a === 'hero' && frame.b !== 'hero' ? (Math.exp(k * 2.6) - 1) / (Math.E ** 2.6 - 1) : k;
    const pos = a.pos.lerp(b.pos, pull);
    const look = a.look.lerp(b.look, pull);
    const cx = lerp(a.cx, b.cx, k);
    const cy = lerp(a.cy, b.cy, k);
    const dist = pos.distanceTo(look);
    pos.x -= this.drift.x * 0.045 * dist * back;
    pos.y += this.drift.y * 0.03 * dist * back;
    this.camera.position.copy(pos);
    this.camera.lookAt(look);
    this.camera.setViewOffset(
      this.vw,
      this.vh,
      (0.5 - cx) * this.vw,
      (0.5 - cy) * this.vh,
      this.vw,
      this.vh
    );
    this.camera.updateMatrixWorld();

    // voices
    const home = this.caret.getWorldPosition(new T.Vector3());
    const edge = (x, y, part) => {
      const p = new T.Vector3(x, y, 0.5).unproject(this.camera).sub(pos).normalize();
      return p.multiplyScalar(dist * part).add(pos);
    };
    this.you.way = this.other.way = 1;
    this.you.to.copy(home);
    this.you.from.copy(this.tall ? edge(1.2, 0.2, 0.55) : edge(0.95, -1.15, 0.5));
    this.you.bend.copy(home).add(new T.Vector3(0.5, -0.05, 1.1));
    this.drawWave(this.you, state.you * back);

    this.other.to.copy(home);
    this.other.from.copy(edge(1.15, 0.5, 0.6));
    this.other.bend.copy(home).add(new T.Vector3(1.5, 0.5, 0.7));
    this.drawWave(this.other, state.other * back, 0.62);

    // the reply leaves the keyboard's speakers and comes toward the reader
    this.agent.way = -1;
    this.agent.to.set(this.tall ? 0.7 : 0.2, 0.1, -0.9);
    this.agent.from.copy(this.tall ? edge(-1.2, 0.22, 0.5) : edge(1.1, 0.2, 0.42));
    if (this.tall) this.agent.bend.set(0.1, 0.3, 0.9);
    else this.agent.bend.set(1.2, 0.5, 0.9);
    this.drawWave(this.agent, state.agent * back);

    this.renderer.render(this.scene, this.camera);
  }
}
