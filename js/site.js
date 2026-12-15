// Connects the page to the 3D scene: scrolling plays the story, the keys play the modes.

import { story, lengthOf, SPOKEN } from './story.js';

const root = document.documentElement;
const stage = document.getElementById('stage');
const canvas = document.getElementById('scene');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const light = matchMedia('(prefers-color-scheme: light)');
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (x) => x * x * (3 - 2 * x);

let scene;
try {
  const { ConfabScene } = await import('./scene.js?v=3');
  root.classList.add('gl');
  scene = new ConfabScene(canvas);
} catch (error) {
  root.classList.remove('gl');
  console.info('3D is not available here, showing the plain page.', error);
}

/* Headline: "spoken" once when the page opens, each letter widening as it is said. */

const letters = [];
for (const line of document.querySelectorAll('#headline > span')) {
  const words = line.textContent.trim().split(' ');
  line.textContent = '';
  words.forEach((word, i) => {
    const w = document.createElement('span');
    w.className = 'w';
    for (const ch of word) {
      const l = document.createElement('span');
      l.className = 'l';
      l.textContent = ch;
      w.append(l);
      letters.push({ el: l, width: 100 });
    }
    line.append(w, i < words.length - 1 ? ' ' : '');
  });
}

let spokenFrom = null;

function speakHeadline(now, dt) {
  if (spokenFrom === null) return 0;
  const at = ((now - spokenFrom) / 1000) * 17; // letters per second
  let loud = 0;
  letters.forEach((l, i) => {
    const voice = Math.exp(-(((i - at) / 2.4) ** 2));
    const want = 100 + 42 * voice;
    loud = Math.max(loud, voice);
    const next = l.width + (want - l.width) * (1 - Math.exp(-dt * 14));
    if (Math.abs(next - l.width) > 0.15) {
      l.width = next;
      l.el.style.fontStretch = `${next.toFixed(1)}%`;
    }
  });
  return loud;
}

/* Scrolling */

const parts = Object.fromEntries(
  [...stage.querySelectorAll('[data-scene]')].map((el) => [el.dataset.scene, el])
);
let marks = [];

// Each mark: scroll position, camera view, and the second of the talk-back story shown there.
function layout() {
  scene?.resize();
  const vh = innerHeight;
  const top = (el) => el.getBoundingClientRect().top + scrollY;
  const hold = parts.speak.offsetHeight - vh; // how long each caption stays put
  marks = [
    [0, 'hero', 0],
    [top(parts.speak) - vh * 0.12, 'speak', 0.15],
    [top(parts.speak) + hold, 'speak', 3.3],
    [top(parts.paste), 'paste', 4.35],
    [top(parts.paste) + hold, 'paste', 5.6],
    [top(parts.reply), 'reply', 7.5],
    [top(parts.reply) + hold, 'reply', 12.8],
    [top(parts.try), 'try', 14]
  ];
}

let mode = null; // the mode being played in "Try the keys"
let began = 0;
let position = scrollY;

function frameAt(y, now) {
  let i = 0;
  while (i < marks.length - 2 && y >= marks[i + 1][0]) i++;
  const [y0, a, t0] = marks[i];
  const [y1, b, t1] = marks[i + 1];
  const k = clamp((y - y0) / Math.max(1, y1 - y0));
  const back = i === 0 ? k : 1;
  let state = story('talkback', t0 + (t1 - t0) * k);
  if (mode) {
    const t = still.matches ? restingSecond[mode] : (now - began) / 1000;
    state = story(mode, Math.min(t, lengthOf(mode)));
    showKeys(state.keys);
  }
  return { a, b, k: smooth(k), back, state, still: still.matches };
}

// With animation turned off, each mode shows its most telling moment instead.
const restingSecond = { dictate: 6, talkback: 9, voice: 6.4, camera: 6 };

/* Try the keys */

const buttons = [...document.querySelectorAll('[data-mode]')];
const status = document.getElementById('status');

function play(name) {
  mode = name;
  began = performance.now();
  for (const b of buttons) {
    const on = b.dataset.mode === name;
    b.setAttribute('aria-pressed', on);
    b.closest('li').classList.toggle('on', on);
  }
  status.textContent = SPOKEN[name];
  wake();
}

function showKeys(keys) {
  const on = buttons.find((b) => b.dataset.mode === mode);
  for (const b of buttons) {
    b.querySelector('.keys').classList.toggle('down', b === on && keys.includes('Ctrl'));
  }
}

for (const b of buttons) b.addEventListener('click', () => play(b.dataset.mode));

addEventListener('keydown', (e) => {
  if (!e.ctrlKey || !e.shiftKey || e.repeat) return;
  const name = { Digit8: 'dictate', Digit7: 'talkback', Digit6: 'voice' }[e.code];
  if (!name) return;
  e.preventDefault();
  const box = parts.try.getBoundingClientRect();
  if (box.top > innerHeight * 0.4 || box.bottom < innerHeight * 0.5) parts.try.scrollIntoView();
  play(name);
});

/* Frames: drawn only while the picture is on screen. */

let running = false;
let visible = true;
let paused = false;
let last = 0;

function tick(now) {
  if (!visible || paused) {
    running = false;
    return;
  }
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  position = still.matches ? scrollY : position + (scrollY - position) * (1 - Math.exp(-dt * 9));
  if (Math.abs(scrollY - position) < 0.3) position = scrollY;
  const frame = frameAt(position, now);
  const loud = still.matches ? 0 : speakHeadline(now, dt);
  if (scene) {
    scene.level = frame.back < 1 ? 0.3 + loud * 0.75 : 0.12;
    scene.render(dt, frame);
  }
  if (still.matches) {
    running = false; // draw again only when something changes
    return;
  }
  requestAnimationFrame(tick);
}

function wake() {
  if (running || !visible || paused) return;
  running = true;
  last = performance.now();
  requestAnimationFrame(tick);
}

new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  wake();
}).observe(stage);

// Play the first mode once when the keys come into view.
new IntersectionObserver(
  ([entry], watcher) => {
    if (!entry.isIntersecting || mode) return;
    play('dictate');
    watcher.disconnect();
  },
  { rootMargin: '-45% 0px -45% 0px' }
).observe(parts.try);

// Scrolling back up hands the laptop back to the story.
addEventListener(
  'scroll',
  () => {
    if (!hold) root.classList.remove('over-logo');
    if (mode && parts.try.getBoundingClientRect().top > innerHeight * 0.6) {
      mode = null;
      for (const b of buttons) {
        b.setAttribute('aria-pressed', false);
        b.closest('li').classList.remove('on');
      }
    }
    if (still.matches) wake();
  },
  { passive: true }
);

addEventListener(
  'pointermove',
  (e) => {
    if (e.pointerType === 'touch') return;
    scene?.pointer.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
  },
  { passive: true }
);

/* The big cursor can be held and spun. Everything around it keeps working as usual. */

const TURN = 0.009; // radians for each pixel dragged
const FASTEST = 22;
let hold = null;

const onLogo = (e, slack) =>
  scene && !paused && !e.target.closest?.('a, button') && scene.onCursor(e.clientX, e.clientY, slack);

function letGo(e) {
  if (!hold || e.pointerId !== hold.id) return;
  // held still before letting go: it stays where it is
  if (e.type === 'pointercancel' || e.timeStamp - hold.at > 90) scene.spinSpeed.set(0, 0);
  hold = null;
  scene.held = false;
  root.classList.remove('holding');
  wake();
}

addEventListener('pointerdown', (e) => {
  if (hold || e.button !== 0 || !onLogo(e, e.pointerType === 'touch' ? 14 : 4)) return;
  hold = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp };
  scene.held = true;
  scene.spinSpeed.set(0, 0);
  root.classList.add('holding');
});

addEventListener('pointermove', (e) => {
  if (!hold) {
    if (e.pointerType !== 'touch') root.classList.toggle('over-logo', !!onLogo(e, 4));
    return;
  }
  if (e.pointerId !== hold.id) return;
  const across = (e.clientX - hold.x) * TURN;
  const down = (e.clientY - hold.y) * TURN;
  const dt = Math.max(0.004, (e.timeStamp - hold.at) / 1000);
  scene.turn(across, down);
  const speed = scene.spinSpeed;
  const mix = 1 - Math.exp(-dt / 0.04);
  speed.set(speed.x + (across / dt - speed.x) * mix, speed.y + (down / dt - speed.y) * mix);
  if (speed.length() > FASTEST) speed.multiplyScalar(FASTEST / speed.length());
  Object.assign(hold, { x: e.clientX, y: e.clientY, at: e.timeStamp });
  wake();
});

addEventListener('pointerup', letGo);
addEventListener('pointercancel', letGo);

// Dragging the cursor must not select the words next to it.
addEventListener('mousedown', (e) => hold && e.preventDefault());

// On touch screens a sideways drag spins it, and an up or down swipe still scrolls the page.
let touch = null;
parts.hero.addEventListener(
  'touchstart',
  (e) => {
    touch = { x: e.touches[0].clientX, y: e.touches[0].clientY, spins: null };
  },
  { passive: true }
);
parts.hero.addEventListener(
  'touchmove',
  (e) => {
    if (!hold || !touch) return;
    touch.spins ??=
      Math.abs(e.touches[0].clientX - touch.x) >= Math.abs(e.touches[0].clientY - touch.y);
    if (touch.spins && e.cancelable) e.preventDefault();
  },
  { passive: false }
);

const pause = document.getElementById('pause');
pause.addEventListener('click', () => {
  paused = !paused;
  root.classList.remove('over-logo');
  pause.firstElementChild.textContent = paused ? 'Resume motion' : 'Pause motion';
  pause.classList.toggle('stopped', paused);
  wake();
});

const theme = () => {
  scene?.setTheme(light.matches ? 'light' : 'dark');
  wake();
};
light.addEventListener('change', theme);
still.addEventListener('change', wake);
new ResizeObserver(() => {
  layout();
  wake();
}).observe(stage);

theme();
layout();
document.fonts.ready.then(() => {
  layout();
  if (!still.matches) spokenFrom = performance.now() + 350;
  wake();
});
