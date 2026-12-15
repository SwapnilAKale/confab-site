// Draws the laptop's desktop on a 2D canvas, which the 3D scene uses as the screen picture.

import { BADGE } from './story.js';

export const W = 1600;
export const H = 1000;

const FONT = '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif';

const THEMES = {
  dark: {
    desk: '#14162b',
    win: '#1d2040',
    side: '#181a35',
    bar: '#0f1124',
    line: '#343861',
    box: '#282c52',
    ink: '#f3f2fb',
    soft: '#9a9dc4',
    me: '#363b6b',
    said: '#7be8d4',
    glow: 'rgba(255,186,61,'
  },
  light: {
    desk: '#e6e8f6',
    win: '#ffffff',
    side: '#f1f2fb',
    bar: '#d3d7ee',
    line: '#cfd3ea',
    box: '#f1f2fb',
    ink: '#191b3a',
    soft: '#6a6e96',
    me: '#e3e6f8',
    said: '#0b7378',
    glow: 'rgba(255,170,30,'
  }
};

const LINE = 48;
const SIZE = 35;

function wrap(ctx, text, width) {
  const lines = [''];
  for (const word of text.split(/(?<= )/)) {
    const last = lines.length - 1;
    if (ctx.measureText(lines[last] + word.trimEnd()).width > width && lines[last]) {
      lines.push(word);
    } else {
      lines[last] += word;
    }
  }
  return lines;
}

function pill(ctx, x, y, w, h, r, fill) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

// Draws the state and returns where the text cursor is, in screen pixels.
export function drawScreen(ctx, state, themeName, visible, icon) {
  const c = THEMES[themeName];
  const text = (size, weight = 400) => {
    ctx.font = `${weight} ${size}px ${FONT}`;
  };
  ctx.globalAlpha = 1;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = c.desk;
  ctx.fillRect(0, 0, W, H);

  // taskbar
  ctx.fillStyle = c.bar;
  ctx.fillRect(0, H - 58, W, 58);
  for (let i = 0; i < 5; i++) pill(ctx, 690 + i * 46, H - 43, 28, 28, 7, i === 2 ? c.soft : c.line);
  if (icon) ctx.drawImage(icon, W - 150, H - 46, 34, 34);
  text(24);
  ctx.fillStyle = c.soft;
  ctx.fillText('^', W - 186, H - 18);

  const notes = state.app === 'notes';
  const cursor = { x: 0, y: 0 };
  let pointer;

  if (notes) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.35)';
    ctx.shadowBlur = 50;
    ctx.shadowOffsetY = 14;
    pill(ctx, 150, 60, 1300, 820, 18, c.win);
    ctx.restore();
    ctx.fillStyle = c.line;
    ctx.fillRect(150, 124, 1300, 2);
    text(27);
    ctx.fillStyle = c.soft;
    ctx.fillText('Notes', 186, 102);
    text(58, 700);
    ctx.fillStyle = c.ink;
    ctx.fillText('Launch week', 240, 246);
    text(SIZE);
    ctx.fillText('Screenshots are ready.', 240, 340);
    ctx.fillText('Release notes need one more read.', 240, 340 + LINE * 1.35);
    const y = 340 + LINE * 2.7;
    const wide = ctx.measureText(state.box).width;
    if (state.fresh > 0) pill(ctx, 230, y - 38, wide + 20, 54, 8, `${c.glow}${state.fresh * 0.55})`);
    ctx.fillStyle = c.ink;
    ctx.fillText(state.box, 240, y);
    cursor.x = 240 + wide + (state.box ? 16 : 6);
    cursor.y = y - 12;
    pointer = { x: 560, y: 590 };
  } else {
    ctx.fillStyle = c.win;
    ctx.fillRect(0, 0, W, H - 58);
    ctx.fillStyle = c.side;
    ctx.fillRect(0, 0, 310, H - 58);
    text(27, 600);
    ctx.fillStyle = c.ink;
    ctx.fillText('Sessions', 36, 62);
    const rows = ['Login test', 'Settings page', 'Search index'];
    rows.forEach((row, i) => {
      if (i === 0) pill(ctx, 18, 92, 274, 56, 12, c.me);
      text(27);
      ctx.fillStyle = i ? c.soft : c.ink;
      ctx.fillText(row, 36, 130 + i * 64);
    });

    // conversation, newest at the bottom
    text(SIZE);
    const blocks = state.chat.map((m) => {
      const lines = wrap(ctx, m.text, m.me ? 760 : 1080);
      return { ...m, lines, h: lines.length * LINE + (m.me ? 34 : 10) };
    });
    let y = 70;
    const total = blocks.reduce((n, b) => n + b.h + 40, 0);
    if (total > 620) y = 690 - total;
    ctx.save();
    ctx.beginPath();
    ctx.rect(310, 0, W - 310, 730);
    ctx.clip();
    for (const b of blocks) {
      if (b.me) {
        const w = Math.max(...b.lines.map((l) => ctx.measureText(l.trimEnd()).width)) + 56;
        pill(ctx, 1530 - w, y, w, b.h, 20, c.me);
        ctx.fillStyle = c.ink;
        b.lines.forEach((l, i) => ctx.fillText(l, 1558 - w, y + 52 + i * LINE));
      } else {
        // words turn teal as they are read aloud
        const letters = b.text.length * (b.said ?? 0);
        let seen = 0;
        b.lines.forEach((l, i) => {
          let x = 380;
          for (const word of l.split(/(?<= )/)) {
            const speaking = letters > seen && b.said < 1;
            ctx.fillStyle = speaking ? c.said : c.ink;
            ctx.fillText(word, x, y + 40 + i * LINE);
            x += ctx.measureText(word).width;
            seen += word.length;
          }
        });
      }
      y += b.h + 40;
    }
    if (state.working) {
      ctx.fillStyle = c.soft;
      ctx.fillText('Reading the test…', 380, y + 40);
    }
    ctx.restore();

    // message box
    pill(ctx, 370, 800, 1170, 104, 24, c.line);
    pill(ctx, 372, 802, 1166, 100, 22, c.box);
    const lines = [state.box];
    const wide = ctx.measureText(state.box).width;
    if (state.fresh > 0)
      pill(ctx, 398, 824, wide + 20, 56, 8, `${c.glow}${state.fresh * 0.55})`);
    ctx.fillStyle = c.ink;
    ctx.fillText(lines[0], 408, 864);
    cursor.x = 408 + wide + (state.box ? 16 : 10);
    cursor.y = 852;
    pointer = { x: 780, y: 700 };
  }

  // camera preview, bottom right
  if (state.cam) {
    const px = 1240;
    const py = 480;
    const { turned, talking } = state.cam;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(px, py, 320, 220, 16);
    ctx.fillStyle = '#0c0e1e';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = turned > 0.5 ? '#7a7a86' : '#35c46f';
    ctx.stroke();
    ctx.clip();
    const cx = px + 160 + turned * 34;
    const cy = py + 104;
    ctx.fillStyle = '#4a4f82';
    ctx.beginPath();
    ctx.ellipse(px + 160, py + 244, 112, 72, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#ffc98d';
    ctx.beginPath();
    ctx.ellipse(cx - turned * 22, cy, 54 - turned * 8, 66, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#2b1f3d';
    ctx.beginPath();
    ctx.ellipse(cx - turned * 34, cy - 40, 60 - turned * 4, 36, 0, Math.PI, 0);
    ctx.fill();
    const face = cx + turned * 8;
    for (const side of [-1, 1]) {
      if (side === 1 && turned > 0.6) continue;
      ctx.beginPath();
      ctx.arc(face + side * 20 * (1 - turned * 0.4), cy - 6, 5, 0, 7);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(face, cy + 32, 15 - turned * 5, 4 + talking * 8, 0, 0, 7);
    ctx.fill();
    ctx.restore();
  }

  // mouse pointer and the status badge beside it
  ctx.save();
  ctx.translate(pointer.x, pointer.y);
  ctx.scale(1.5, 1.5);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 24);
  ctx.lineTo(6, 18.5);
  ctx.lineTo(10, 27);
  ctx.lineTo(14, 25);
  ctx.lineTo(10.4, 17);
  ctx.lineTo(18, 17);
  ctx.closePath();
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#111';
  ctx.lineWidth = 1.6;
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  if (state.badge) {
    const [label, colour] = BADGE[state.badge];
    text(36, 600);
    const w = ctx.measureText(label).width + 48;
    pill(ctx, pointer.x + 36, pointer.y + 26, w, 62, 31, colour);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, pointer.x + 60, pointer.y + 69);
  }

  // Before the pull-back the screen is empty, so it blends into the page.
  if (visible < 1) {
    ctx.globalAlpha = 1 - visible;
    ctx.fillStyle = c.desk;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  return cursor;
}

export const deskColour = (themeName) => THEMES[themeName].desk;
