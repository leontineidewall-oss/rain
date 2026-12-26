// rain · sound, written in code. No files: rain is filtered noise, drops are short sine plinks, thunder is low noise, a payout is a glass chime.
export class Score {
  constructor(){ this.on = (() => { try { return localStorage.getItem("rain:snd") !== "off"; } catch (e) { return true; } })(); this.ctx = null; this.bedOn = null; }
  wake(){ if (this.ctx || !this.on) return !!this.ctx; try { const C = window.AudioContext || window.webkitAudioContext; this.ctx = new C(); } catch (e) { return false; }
    const c = this.ctx; this.out = c.createGain(); this.out.gain.value = .9; const comp = c.createDynamicsCompressor(); this.out.connect(comp); comp.connect(c.destination); this.verb = this.reverb(3.2); return true; }
  toggle(){ this.on = !this.on; try { localStorage.setItem("rain:snd", this.on ? "on" : "off"); } catch (e) {} if (!this.on && this.ctx) { this.ctx.close(); this.ctx = null; this.bedOn = null; } return this.on; }
  get t(){ return this.ctx ? this.ctx.currentTime : 0; }
  reverb(sec){ const c = this.ctx, n = c.sampleRate * sec, b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.4); }
    const v = c.createConvolver(); v.buffer = b; const wet = c.createGain(); wet.gain.value = .3; v.connect(wet); wet.connect(this.out); const o = c.createGain(); o.connect(v); o.connect(this.out); return o; }
  buf(sec, pink){ const c = this.ctx, n = c.sampleRate * sec, b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (pink) { b0 = .99765 * b0 + w * .099; b1 = .963 * b1 + w * .2965; b2 = .57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * .1848) * .18; } else d[i] = w; } } return b; }
  env(g, t, a, peak, d){ g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); }
  tone(f, t, peak, d, type, a, dest){ const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type || "sine"; o.frequency.value = f; this.env(g, t, a || .003, peak, d); o.connect(g); g.connect(dest || this.verb); o.start(t); o.stop(t + d + .1); return o; }
  // a single drop: a fast falling sine, like water hitting water
  drop(t, k){ const c = this.ctx, o = c.createOscillator(), g = c.createGain(), f = 900 + Math.random() * 1400; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.1, t + .035);
    this.env(g, t, .002, .05 * (k || 1), .09); o.connect(g); g.connect(this.verb); o.start(t); o.stop(t + .15); }
  thunder(t){ const c = this.ctx, s = c.createBufferSource(); s.buffer = this.buf(5, true); const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(90, t + 4.5);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.9, t + .08); g.gain.exponentialRampToValueAtTime(.25, t + .7); g.gain.linearRampToValueAtTime(.4, t + 1.1); g.gain.exponentialRampToValueAtTime(.0001, t + 4.8);
    s.connect(lp); lp.connect(g); g.connect(this.verb); s.start(t); }
  cue(name, at){ if (!this.ctx) return; const t = Math.max(this.t, at == null ? this.t : at);
    if (name === "first") { for (let i = 0; i < 6; i++) this.drop(t + i * (.42 - i * .05) + Math.random() * .05, .9); }
    if (name === "pour") { this.rainSwell(t, 2.5); for (let i = 0; i < 26; i++) this.drop(t + Math.random() * 2.4, .6); }
    if (name === "thunder") this.thunder(t);
    if (name === "pay") { [1568, 2093, 2637].forEach((f, i) => this.tone(f, t + i * .06, .04, 1.6)); this.tone(1046.5, t, .05, 2.2); }
    if (name === "tick") { this.tone(1760, t, .02, .15); }
    if (name === "pin") { this.tone(1318.5, t, .05, 1.2); this.tone(1975.5, t + .08, .03, 1); } }
  rainSwell(t, d){ if (this.bedOn) return; const c = this.ctx; this.bed(t, d); }
  // the bed: steady rain on a roof, very quiet
  bed(at, rise){ if (!this.ctx || this.bedOn) return; const c = this.ctx, t = at || this.t, s = c.createBufferSource(); s.buffer = this.buf(6, false); s.loop = true;
    const hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 900; const bp = c.createBiquadFilter(); bp.type = "lowpass"; bp.frequency.value = 5200;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.035, t + (rise || 5)); s.connect(hp); hp.connect(bp); bp.connect(g); g.connect(this.out); s.start(t);
    const s2 = c.createBufferSource(); s2.buffer = this.buf(7, true); s2.loop = true; const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 420; const g2 = c.createGain(); g2.gain.setValueAtTime(0, t); g2.gain.linearRampToValueAtTime(.05, t + (rise || 5) + 1);
    s2.connect(lp); lp.connect(g2); g2.connect(this.out); s2.start(t); this.bedOn = { s, s2 };
    const drip = () => { if (!this.ctx || !this.bedOn) return; this.drop(this.t + .01, .35); setTimeout(drip, 900 + Math.random() * 2600); }; setTimeout(drip, 1500); } }
