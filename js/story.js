// What happens on the laptop, second by second, in each mode.
// story(mode, t) returns the state to draw. The badges use the app's own labels and colours.

export const BADGE = {
  starting: ['○ Starting…', '#606068'],
  dictating: ['● Dictating', '#c82828'],
  talkback: ['◆ Talk-back', '#783cc8'],
  transcribing: ['… Transcribing', '#2864be'],
  pasted: ['✓ Pasted', '#1e8c46'],
  preparing: ['… Preparing reply', '#146e78'],
  speaking: ['♪ Speaking', '#14828c'],
  voice: ['○ Voice — waiting for you to speak', '#405c54'],
  listening: ['◉ Voice — listening', '#008c50'],
  sent: ['➤ Sent', '#1e8c46'],
  interrupt: ['♪ Speaking — talk to interrupt', '#14828c'],
  camera: ['● Dictating (camera)', '#c82828'],
  away: ['◌ Camera — looking away', '#606068']
};

const ASK = 'Why is the test failing?';
const REPLY =
  'The ten-minute login test fails because the session expiry adds the thirty-minute timeout as seconds instead of minutes, so sessions end after thirty seconds.';
const NOTE = 'Meeting moved to Thursday. Bring the launch checklist.';
const FIX = 'Go ahead and fix it.';
const FIXED =
  'I changed the session timeout to count in minutes instead of seconds, and all eight tests now pass.';
const MORE = 'Add a test for that too.';
const ADDED = 'Added one. All nine tests pass.';
const CAM_A = 'Rename the button to Save changes.';
const CAM_B = ' Then move it to the top right.';

const within = (t, a, b) => t >= a && t < b;
// 0 to 1 and back to 0 over a..b, with soft ends
const swell = (t, a, b, soft = 0.35) =>
  Math.max(0, Math.min(1, (t - a) / soft, (b - t) / soft));

const base = () => ({
  app: 'agent',
  badge: null,
  box: '',
  fresh: 0, // highlight on text that was just pasted
  chat: [],
  keys: [],
  you: 0,
  other: 0,
  agent: 0,
  cam: null,
  working: false
});

function talkback(t) {
  const s = base();
  if (within(t, 0.1, 0.45) || within(t, 3.5, 3.8)) s.keys = ['Ctrl', 'Shift', '7'];
  if (within(t, 0.2, 0.8)) s.badge = 'starting';
  if (within(t, 0.8, 3.6)) s.badge = 'talkback';
  s.you = swell(t, 0.9, 3.5);
  if (within(t, 3.6, 4.3)) s.badge = 'transcribing';
  if (within(t, 4.3, 6)) {
    s.badge = t < 5.7 ? 'pasted' : null;
    s.box = ASK;
    s.fresh = Math.max(0, 1 - (t - 4.3) / 0.9);
  }
  if (within(t, 5.8, 6.1)) s.keys = ['Enter'];
  if (t >= 6) s.chat.push({ me: true, text: ASK });
  s.working = within(t, 6.2, 7);
  if (t >= 7) {
    s.badge = t < 7.4 ? 'preparing' : t < 13 ? 'speaking' : null;
    s.chat.push({ text: REPLY, said: Math.min(1, Math.max(0, (t - 7.5) / 5.3)) });
    s.agent = swell(t, 7.4, 13);
  }
  return s;
}

function dictate(t) {
  const s = base();
  s.app = 'notes';
  if (within(t, 0.1, 0.45) || within(t, 3.7, 4)) s.keys = ['Ctrl', 'Shift', '8'];
  if (within(t, 0.2, 0.8)) s.badge = 'starting';
  if (within(t, 0.8, 3.8)) s.badge = 'dictating';
  s.you = swell(t, 0.9, 3.7);
  if (within(t, 3.8, 4.5)) s.badge = 'transcribing';
  if (t >= 4.5) {
    s.badge = t < 7 ? 'pasted' : null;
    s.box = NOTE;
    s.fresh = Math.max(0, 1 - (t - 4.5) / 0.9);
  }
  return s;
}

function voice(t) {
  const s = base();
  s.chat.push({ me: true, text: ASK }, { text: REPLY, said: 1 });
  if (within(t, 0.1, 0.45)) s.keys = ['Ctrl', 'Shift', '6'];
  if (t >= 0.3) s.badge = 'voice';
  if (within(t, 1.6, 3.6)) s.badge = 'listening';
  if (within(t, 3.6, 4.5)) s.badge = 'sent';
  s.you = Math.max(swell(t, 1.5, 3.3), swell(t, 7.6, 9.2));
  if (t >= 3.8) s.chat = [{ me: true, text: FIX }];
  s.working = within(t, 4.2, 4.9);
  if (t >= 4.9) {
    const stop = 7.8; // you talk over it, and it stops
    s.chat.push({ text: FIXED, said: Math.min(0.55, Math.max(0, (t - 5) / 5)) });
    s.agent = swell(t, 4.9, stop);
    if (t < stop) s.badge = 'interrupt';
  }
  if (within(t, 7.8, 9.5)) s.badge = 'listening';
  if (within(t, 9.5, 10.3)) s.badge = 'sent';
  if (t >= 9.7) s.chat.push({ me: true, text: MORE });
  s.working = s.working || within(t, 10, 10.7);
  if (t >= 10.7) {
    s.chat.push({ text: ADDED, said: Math.min(1, (t - 10.7) / 2.3) });
    s.agent = Math.max(s.agent, swell(t, 10.7, 13.2));
    s.badge = t < 13.2 ? 'interrupt' : 'voice';
  }
  return s;
}

function camera(t) {
  const s = base();
  if (within(t, 0.1, 0.45)) s.keys = ['Ctrl', 'Shift', '8'];
  if (within(t, 0.2, 0.8)) s.badge = 'starting';
  if (t >= 0.8) s.badge = 'camera';
  const turned = swell(t, 4.4, 8.2, 0.5);
  s.you = Math.max(swell(t, 1, 3.3), swell(t, 8.4, 10.4));
  s.other = swell(t, 5, 7.8);
  if (turned > 0.5) s.badge = 'away';
  if (within(t, 3.6, 4.4) || within(t, 10.7, 12)) s.badge = 'pasted';
  if (t >= 3.6) {
    s.box = CAM_A;
    s.fresh = Math.max(0, 1 - (t - 3.6) / 0.9);
  }
  if (t >= 10.7) {
    s.box = CAM_A + CAM_B;
    s.fresh = Math.max(0, 1 - (t - 10.7) / 0.9);
  }
  if (t >= 0.5) s.cam = { turned, talking: s.you };
  return s;
}

const SCRIPTS = {
  talkback: [talkback, 14],
  dictate: [dictate, 7.6],
  voice: [voice, 14.5],
  camera: [camera, 12.6]
};

export const story = (mode, t) => SCRIPTS[mode][0](t);
export const lengthOf = (mode) => SCRIPTS[mode][1];

// Text for screen readers when a mode is played.
export const SPOKEN = {
  talkback: 'Talk-back: you ask why the test is failing, and the agent’s reply is read aloud.',
  dictate: 'Dictate: what you say is pasted into a notes window.',
  voice:
    'Voice mode: your message is sent when you pause, and talking over the reply interrupts it.',
  camera: 'Camera mode: what is said while you look away is not pasted.'
};
