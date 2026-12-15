'use strict';
/*
 * Музична скринька: грає мелодії з нот через Web Audio або власний аудіофайл.
 * Функція самодостатня (без зовнішніх залежностей), тому її вихідний код
 * вбудовується і в завантажувану HTML-візитівку.
 */
function createMusicBox() {
  let ctx = null, master = null, timer = null, audioEl = null, state = null, noteCb = null;
  const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  function freq(n) {
    const m = /^([A-G])(#|b)?(\d)$/.exec(n);
    if (!m) return 0;
    const midi = (+m[3] + 1) * 12 + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    return 440 * Math.pow(2, (midi - 69) / 12);
  }
  function parse(s) {
    return s.trim().split(/\s+/).map((t) => {
      const i = t.lastIndexOf(':');
      return i < 0 ? { n: t, d: 1 } : { n: t.slice(0, i), d: parseFloat(t.slice(i + 1)) || 1 };
    });
  }
  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.45;
    // легке «відлуння» для атмосфери музичної скриньки
    const delay = ctx.createDelay();
    delay.delayTime.value = 0.23;
    const fb = ctx.createGain(); fb.gain.value = 0.28;
    const wet = ctx.createGain(); wet.gain.value = 0.22;
    master.connect(ctx.destination);
    master.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(ctx.destination);
  }
  function bell(f, t, dur) {
    const len = Math.max(1.1, dur + 0.6);
    [[1, 0.5, 'sine'], [2, 0.16, 'sine'], [3, 0.05, 'triangle'], [4.2, 0.025, 'sine']].forEach(([mul, g, type]) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * mul;
      const v = ctx.createGain();
      v.gain.setValueAtTime(0, t);
      v.gain.linearRampToValueAtTime(g, t + 0.006);
      v.gain.exponentialRampToValueAtTime(0.0008, t + len / Math.pow(mul, 0.3));
      o.connect(v); v.connect(master);
      o.start(t); o.stop(t + len + 0.05);
    });
  }
  function stop() {
    if (timer) clearInterval(timer);
    timer = null; state = null; noteCb = null;
    if (audioEl) { audioEl.pause(); audioEl = null; }
  }
  function playSong(song, onNote, loop = true) {
    stop(); init();
    if (ctx.state === 'suspended') ctx.resume();
    noteCb = onNote || null;
    state = { notes: parse(song.notes), spb: 60 / song.bpm, i: 0, t: ctx.currentTime + 0.08 };
    const tick = () => {
      while (state && state.t < ctx.currentTime + 0.25) {
        const nt = state.notes[state.i];
        const dur = nt.d * state.spb;
        if (nt.n !== 'R') {
          const f = freq(nt.n);
          if (f) {
            bell(f, state.t, dur);
            if (noteCb) { const cb = noteCb, name = nt.n; setTimeout(() => cb(name), Math.max(0, (state.t - ctx.currentTime) * 1000)); }
          }
        }
        state.t += dur;
        state.i += 1;
        if (state.i >= state.notes.length) {
          if (!loop) { const end = (state.t - ctx.currentTime) * 1000; state = null; clearInterval(timer); timer = setTimeout(() => { timer = null; }, end); return; }
          state.i = 0; state.t += state.spb * 2;
        }
      }
    };
    tick();
    timer = setInterval(tick, 60);
  }
  function playUrl(src, onNote) {
    stop();
    audioEl = new Audio(src);
    audioEl.loop = true;
    if (onNote) timer = setInterval(() => onNote(null), 480);
    return audioEl.play();
  }
  return { playSong, playUrl, stop, get playing() { return !!(state || audioEl); } };
}
