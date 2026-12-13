// Synthesised sound: no audio files, just WebAudio oscillators shaped into
// chimes, a gate's iron groan, a wraith's shriek and a soft cave drone.

export function createAudio() {
  let ctx = null, master = null, muted = false, drone = null;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    return true;
  }
  function tone(freq, dur, type = 'sine', vol = 0.25, slideTo = null, delay = 0) {
    if (muted || !ensure()) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain); gain.connect(master);
    osc.start(t); osc.stop(t + dur + 0.05);
  }
  return {
    unlock() { ensure(); },
    setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.5; },
    play(event) {
      if (event === 'gem') { tone(1318, 0.22, 'sine', 0.22); tone(1975, 0.3, 'sine', 0.14, null, 0.05); }
      else if (event === 'key') [880, 1174, 1568].forEach((f, i) => tone(f, 0.32, 'triangle', 0.24, null, i * 0.09));
      else if (event === 'door') { tone(98, 0.7, 'sawtooth', 0.16, 55); tone(392, 0.5, 'triangle', 0.2, 587, 0.18); }
      else if (event === 'locked') tone(196, 0.18, 'square', 0.1, 147);
      else if (event === 'hit') tone(880, 0.45, 'sawtooth', 0.2, 220);
      else if (event === 'complete') [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.55, 'triangle', 0.24, null, i * 0.11));
      else if (event === 'gameover') [392, 330, 262, 196].forEach((f, i) => tone(f, 0.6, 'triangle', 0.22, null, i * 0.2));
      else if (event === 'step') tone(180 + Math.random() * 40, 0.05, 'sine', 0.03);
    },
    startDrone() {
      if (drone || !ensure()) return;
      const osc = ctx.createOscillator(), gain = ctx.createGain(), lfo = ctx.createOscillator(), lfoGain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = 55;
      gain.gain.value = 0.035;
      lfo.frequency.value = 0.07; lfoGain.gain.value = 0.018;
      lfo.connect(lfoGain); lfoGain.connect(gain.gain);
      osc.connect(gain); gain.connect(master);
      osc.start(); lfo.start();
      drone = osc;
    },
  };
}
