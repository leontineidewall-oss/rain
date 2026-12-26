// rain · the world: a dot-matrix Earth at night, real rain falling where Open-Meteo says it is raining, a spot for every wallet, beams where holders get paid
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const rng = s => () => (s = (s * 48271) % 2147483647) / 2147483647;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, D2R = Math.PI / 180;
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, eout = t => 1 - Math.pow(1 - t, 3);
// lon 0 faces +z, east is +x, north is +y
export const vec = (lat, lon, r = 1) => new THREE.Vector3(Math.cos(lat * D2R) * Math.sin(lon * D2R) * r, Math.sin(lat * D2R) * r, Math.cos(lat * D2R) * Math.cos(lon * D2R) * r);
const angle = (a, b) => { const p = vec(a[0], a[1]), q = vec(b[0], b[1]); return Math.acos(clamp(p.dot(q), -1, 1)) / D2R; };
function soft(col, a, p = 2.2){ const N = 128, c = document.createElement("canvas"); c.width = c.height = N; const x = c.getContext("2d"), g = x.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
  for (let i = 0; i <= 20; i++) { const t = i / 20; g.addColorStop(t, `rgba(${col},${(a * Math.pow(1 - t, p)).toFixed(4)})`); } x.fillStyle = g; x.fillRect(0, 0, N, N); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx; }
function ringTex(){ const N = 256, c = document.createElement("canvas"); c.width = c.height = N; const x = c.getContext("2d"); x.strokeStyle = "rgba(160,235,255,1)"; x.lineWidth = 6; x.beginPath(); x.arc(N / 2, N / 2, N / 2 - 8, 0, 7); x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
// a flat thing lying on the globe at lat, lon
function onGlobe(obj, lat, lon, r){ const p = vec(lat, lon, r); obj.position.copy(p); obj.lookAt(p.clone().multiplyScalar(2)); return obj; }

export class World {
  constructor(cv, o){ o = o || {}; const low = this.low = !!o.low; this.cv = cv;
    const R = this.R = new THREE.WebGLRenderer({ canvas: cv, antialias: !low, alpha: false, preserveDrawingBuffer: !!o.keep, powerPreference: "high-performance" });
    R.setPixelRatio(Math.min(devicePixelRatio || 1, low ? 1.25 : 2)); R.setClearColor(0x03060b, 1); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
    const S = this.S = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(34, 1, .05, 200);
    this.tilt = new THREE.Group(); this.spin = new THREE.Group(); this.tilt.add(this.spin); S.add(this.tilt);
    // stars
    { const r = rng(3), P = [], C = []; for (let i = 0; i < (low ? 700 : 1600); i++) { const v = new THREE.Vector3(r() - .5, r() - .5, r() - .5).normalize().multiplyScalar(40 + r() * 40); P.push(v.x, v.y, v.z); const b = .35 + r() * .65; C.push(b * .8, b * .9, b); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
      S.add(this.stars = new THREE.Points(g, new THREE.PointsMaterial({ size: .09, vertexColors: true, transparent: true, opacity: .6, depthWrite: false }))); }
    // the ocean: dark glass with a lit edge
    this.U = { uTime: { value: 0 }, uSun: { value: new THREE.Vector3(-.55, .5, .65).normalize() } };
    this.ocean = new THREE.Mesh(new THREE.SphereGeometry(1, low ? 64 : 128, low ? 48 : 96), new THREE.ShaderMaterial({ uniforms: this.U,
      vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 w = modelMatrix * vec4(position,1.); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 uSun; varying vec3 vN; varying vec3 vV; void main(){ float l = clamp(dot(vN, uSun) * .5 + .5, 0., 1.); float f = pow(1. - max(dot(vN, vV), 0.), 3.);
        vec3 c = mix(vec3(.004,.009,.02), vec3(.012,.032,.064), l * l); c += vec3(.22,.62,1.) * f * .26 * (.3 + .7 * l); gl_FragColor = vec4(c, 1.); }` }));
    this.spin.add(this.ocean);
    // the air: a soft glow around the edge
    this.air = new THREE.Mesh(new THREE.SphereGeometry(1.16, 64, 48), new THREE.ShaderMaterial({ uniforms: this.U, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec3 vN; varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position,1.); vN = normalize(mat3(modelMatrix) * normal); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 uSun; varying vec3 vN; varying vec3 vP; void main(){ vec3 v = normalize(cameraPosition - vP); float f = pow(clamp(dot(-vN, v) / .5, 0., 1.), 3.4) * .62; float l = clamp(dot(-vN, uSun) * .5 + .62, .25, 1.);
        gl_FragColor = vec4(vec3(.32,.78,1.) * f * l, f * l); }` }));
    this.tilt.add(this.air);
    this.groupWet = new THREE.Group(); this.spin.add(this.groupWet);
    this.st = { dist: 11.88, shift: 0, lat: 18, lon: 8, spin: 2, beams: 0, pins: 0, rain: 1, you: 0, split: 0 };
    this.states = {
      intro: { dist: 13.2, shift: 0, lat: 22, lon: -20, spin: 6, beams: 0, pins: 0, rain: 1, you: 0, split: 0 },
      hero: { dist: 4.29, shift: .22, lat: 22, lon: 8, spin: 2.2, beams: .9, pins: .6, rain: 1, you: 0, split: 0 },
      now: { dist: 4.88, shift: -.2, lat: 16, lon: null, spin: 3, beams: 0, pins: 0, rain: 1, you: 0, split: 0 },
      spot: { dist: 3.6, shift: .21, lat: 0, lon: 0, spin: 0, beams: 0, pins: 0, rain: 1, you: 1, split: 0, focus: true },
      h0: { dist: 3.96, shift: -.2, lat: 20, lon: null, spin: 4, beams: 0, pins: 0, rain: .3, you: 0, split: 0 },
      h1: { dist: 3.83, shift: -.2, lat: 20, lon: null, spin: 3, beams: 0, pins: 1, rain: .25, you: 0, split: 0 },
      h2: { dist: 3.63, shift: -.2, lat: 20, lon: null, spin: 2, beams: 0, pins: 1, rain: 1, you: 0, split: 0 },
      h3: { dist: 3.63, shift: -.2, lat: 20, lon: null, spin: 2, beams: .45, pins: 1, rain: 1, you: 0, split: 1 },
      h4: { dist: 3.76, shift: -.2, lat: 20, lon: null, spin: 2, beams: 1, pins: 1, rain: 1, you: 0, split: 1 },
      h5: { dist: 4.09, shift: -.2, lat: 20, lon: null, spin: 3, beams: .6, pins: .7, rain: .8, you: 0, split: 1 },
      wide: { dist: 6.07, shift: 0, lat: 18, lon: null, spin: 3, beams: .4, pins: .5, rain: .8, you: 0, split: 0 },
      close: { dist: 3.83, shift: 0, lat: 22, lon: null, spin: 3, beams: .9, pins: .7, rain: 1, you: 0, split: 0 } };
    this.target = "hero"; this.drag = 0; this.dragV = 0; this.tags = []; this.focus = null; this.wet = []; this.pinsW = []; this.introT = null; this.last = performance.now(); this.t0 = this.last; this.lonSpin = 8;
    this.C = new EffectComposer(R); this.C.addPass(new RenderPass(S, this.cam)); if (!low) { this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .55, .5, .8); this.C.addPass(this.bloom); } this.C.addPass(new OutputPass());
    this.resize(); addEventListener("resize", () => this.resize()); }
  // land dots from the half-degree grid
  setEarth(E){ const N = this.low ? 22000 : 52000, ga = Math.PI * (3 - Math.sqrt(5)), P = [], LL = [];
    for (let i = 0; i < N; i++) { const y = 1 - (i + .5) / N * 2, lat = Math.asin(y) / D2R, lon = ((ga * i / D2R) % 360 + 540) % 360 - 180; if (!E.cell(lat, lon)) continue; const v = vec(lat, lon, 1.002); P.push(v.x, v.y, v.z); LL.push(lat, lon); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); this.wetA = new Float32Array(P.length / 3); g.setAttribute("aWet", new THREE.BufferAttribute(this.wetA, 1)); this.LL = LL;
    this.dots = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: Object.assign({ uSize: { value: this.low ? 2.6 : 2.4 }, uPR: { value: this.R.getPixelRatio() }, uRain: { value: 1 } }, this.U), transparent: true, depthWrite: false,
      vertexShader: `attribute float aWet; uniform float uSize, uPR, uRain, uTime; uniform vec3 uSun; varying float vA; varying float vW; void main(){ vec4 w = modelMatrix * vec4(position,1.); vec3 n = normalize(w.xyz); vec3 v = normalize(cameraPosition - w.xyz);
        float face = dot(n, v); vA = smoothstep(.0, .25, face) * (.42 + .58 * clamp(dot(n, uSun) * .6 + .55, 0., 1.)); vW = aWet * uRain * (.8 + .2 * sin(uTime * 2. + position.x * 40.)); vec4 mv = viewMatrix * w; gl_PointSize = uSize * uPR * (1. + vW * .7) * (3.2 / -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vA; varying float vW; void main(){ vec2 c = gl_PointCoord - .5; float d = length(c); if (d > .5) discard; float a = smoothstep(.5, .2, d);
        vec3 base = vec3(.55,.66,.80); vec3 wet = vec3(.50,.92,1.15); gl_FragColor = vec4(mix(base, wet, vW), a * vA * mix(.62, 1., vW)); }` }));
    this.spin.add(this.dots); this.paintWet(); }
  // the sky: wet points from Open-Meteo. each becomes a cloud, a radar glow and falling streaks
  setSky(sky){ if (!sky) return; const pts = []; (sky.grid || []).forEach(g => { if (g[2] >= .1) pts.push({ lat: g[0], lon: g[1], mm: g[2] }); }); (sky.cities || []).forEach(c => { if (c.mm >= .1) pts.push({ lat: c.lat, lon: c.lon, mm: c.mm }); });
    this.wet = pts.slice(0, 90); this.buildRain(); this.paintWet(); this.buildPins(); }
  paintWet(){ if (!this.dots) return; const W = this.wetA, L = this.LL, cells = this.wet.map(w => ({ v: vec(w.lat, w.lon), k: Math.min(1, .45 + w.mm / 6), r: Math.cos((5 + Math.min(4, w.mm)) * D2R) }));
    for (let i = 0; i < W.length; i++) { const p = vec(L[i * 2], L[i * 2 + 1]); let best = 0; for (const c of cells) { const d = p.dot(c.v); if (d > c.r) best = Math.max(best, c.k * (d - c.r) / (1 - c.r) * 1.6); } W[i] = Math.min(1, best); }
    this.dots.geometry.attributes.aWet.needsUpdate = true; }
  buildRain(){ if (this.rain) { this.groupWet.remove(this.rain); this.rain.geometry.dispose(); } this.groupWet.clear();
    const r = rng(17), cloudT = soft("190,220,245", .55, 1.6), glowT = soft("90,205,255", .8, 1.8), S = [];
    this.wet.forEach(w => { const k = Math.min(1, .35 + w.mm / 5);
      for (let j = 0; j < (this.low ? 2 : 4); j++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudT, transparent: true, depthWrite: false, opacity: .16 + .12 * k }));
        s.position.copy(vec(w.lat + (r() - .5) * 4, w.lon + (r() - .5) * 6, 1.02 + r() * .01)); s.scale.setScalar(.08 + r() * .09 * (.6 + k)); s.userData.o = s.material.opacity; this.groupWet.add(s); }
      const gl = onGlobe(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .55 * k })), w.lat, w.lon, 1.004);
      gl.scale.setScalar(.16 + .1 * k); gl.userData.o = gl.material.opacity; this.groupWet.add(gl);
      const n = Math.round((this.low ? 10 : 22) + Math.min(10, w.mm) * (this.low ? 4 : 9));
      for (let j = 0; j < n; j++) { const a = r() * 6.283, d = Math.sqrt(r()) * 3.2; S.push({ d: vec(w.lat + Math.sin(a) * d, w.lon + Math.cos(a) * d / Math.max(.2, Math.cos(w.lat * D2R))), ph: r(), sp: .55 + r() * .6, len: .018 + r() * .03 }); } });
    this.streaks = S; const g = new THREE.BufferGeometry(); this.rp = new Float32Array(S.length * 6); const col = new Float32Array(S.length * 6);
    for (let i = 0; i < S.length; i++) { col.set([.2, .45, .6, .7, .95, 1.1], i * 6); }
    g.setAttribute("position", new THREE.BufferAttribute(this.rp, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: { uOp: { value: .7 } }, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      vertexShader: `varying vec3 vC; varying float vF; void main(){ vC = color; vec4 w = modelMatrix * vec4(position,1.); vF = smoothstep(.35, .75, dot(normalize(w.xyz), normalize(cameraPosition - w.xyz))); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uOp; varying vec3 vC; varying float vF; void main(){ gl_FragColor = vec4(vC * vF * uOp, 1.); }` })); this.groupWet.add(this.rain); }
  // where holders would live: 180 spots from the same rule the page uses. lit beams on the ones under rain
  setSpots(list){ this.spots = list; this.buildPins(); }
  buildPins(){ if (!this.spots) return; if (this.pinG) { this.spin.remove(this.pinG); } const G = this.pinG = new THREE.Group(); this.spin.add(G);
    const dotT = soft("200,240,255", 1, 1.4), N = this.spots.length, wetSet = this.spots.map(s => this.wet.some(w => angle([s.lat, s.lon], [w.lat, w.lon]) < 4.2));
    const mk = wet => { const g = new THREE.BufferGeometry(), P = []; this.spots.forEach((s, i) => { if (wetSet[i] !== wet) return; const v = vec(s.lat, s.lon, 1.008); P.push(v.x, v.y, v.z); });
      g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); const p = new THREE.Points(g, new THREE.PointsMaterial({ map: dotT, size: wet ? .2 : .12, color: wet ? 0xd2f8ff : 0x9db4cf, transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending })); G.add(p); return p; };
    this.pinPts = mk(false); this.pinWet = mk(true);
    const bm = new THREE.MeshBasicMaterial({ color: 0x9ceaff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }); this.beamM = bm;
    const bgeo = new THREE.CylinderGeometry(.0028, .007, 1, 6, 1, true); bgeo.translate(0, .5, 0);
    this.beams = []; this.spots.forEach((s, i) => { if (!wetSet[i]) return; const b = new THREE.Mesh(bgeo, bm), p = vec(s.lat, s.lon, 1.004); b.position.copy(p); b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().normalize()); b.userData.h = .2 + ((i * 7919) % 100) / 100 * .22; b.scale.set(1, .0001, 1); G.add(b); this.beams.push(b); });
    const rT = ringTex(); this.rings = this.beams.slice(0, 40).map((b, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: rT, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.position.copy(b.position); m.lookAt(b.position.clone().multiplyScalar(2)); m.userData.ph = i * .37; G.add(m); return m; });
    this.wetCount = this.beams.length; }
  // your spot: a pin, a beam, a ring
  setYou(s){ if (!this.you) { const G = this.you = new THREE.Group(); this.spin.add(G); const bgeo = new THREE.CylinderGeometry(.003, .008, 1, 8, 1, true); bgeo.translate(0, .5, 0);
      G.userData.beam = new THREE.Mesh(bgeo, new THREE.MeshBasicMaterial({ color: 0xbff4ff, transparent: true, opacity: .0, blending: THREE.AdditiveBlending, depthWrite: false }));
      G.userData.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft("150,235,255", 1, 1.5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
      G.userData.core = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft("255,255,255", 1, .8), transparent: true, depthWrite: false, opacity: 0 }));
      const rT = ringTex(); G.userData.rings = [0, 1, 2].map(i => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: rT, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); m.userData.ph = i / 3; G.add(m); return m; });
      G.add(G.userData.beam, G.userData.glow, G.userData.core); }
    const G = this.you, p = vec(s.lat, s.lon, 1.004); G.userData.p = p; G.userData.beam.position.copy(p); G.userData.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().normalize());
    G.userData.glow.position.copy(vec(s.lat, s.lon, 1.012)); G.userData.core.position.copy(vec(s.lat, s.lon, 1.012)); G.userData.rings.forEach(m => { m.position.copy(p); m.lookAt(p.clone().multiplyScalar(2)); });
    this.focus = { lat: s.lat, lon: s.lon }; this.youT = 0; }
  resize(){ const w = innerWidth, h = innerHeight; this.R.setSize(w, h, false); this.C.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.w = w; this.h = h; if (this.bloom) this.bloom.resolution.set(w / 2, h / 2); }
  go(n){ if (this.states[n]) this.target = n; }
  intro(t){ this.introT = t; }
  frame(now){ now = now || performance.now(); const dt = Math.min(.05, (now - this.last) / 1000); this.last = now; const time = (now - this.t0) / 1000; this.U.uTime.value = time;
    let S = this.states[this.target]; if (S.focus && !this.focus) S = this.states.hero; let k = 1 - Math.pow(.03, dt);
    if (this.introT != null) { const t = this.introT, a = this.states.intro, b = this.states.hero, m = ease(clamp((t - .15) / .85, 0, 1)); S = Object.assign({}, b, { dist: lerp(a.dist, b.dist, m), shift: lerp(0, b.shift, ease(clamp((t - .7) / .3, 0, 1))), lat: lerp(a.lat, b.lat, m), beams: t > .72 ? b.beams : 0, pins: t > .6 ? b.pins : 0 }); k = 1; }
    const st = this.st, mob = this.w <= 820;
    ["dist", "shift", "beams", "pins", "rain", "you", "split"].forEach(n => { st[n] = lerp(st[n], n === "shift" && mob ? 0 : S[n], k); });
    // where the globe faces: spin on its own, or turn to a spot
    if (S.focus && this.focus) { let d = ((this.focus.lon - this.lonSpin + 540) % 360) - 180; this.lonSpin += d * k; st.lat = lerp(st.lat, this.focus.lat * .85, k); }
    else { this.lonSpin += (S.spin || 0) * dt; st.lat = lerp(st.lat, S.lat, k); }
    if (this.introT != null) this.lonSpin = lerp(-40, 8, ease(clamp(this.introT, 0, 1)));
    if (!this.dragging) { this.drag += this.dragV * dt; this.dragV *= Math.pow(.04, dt); }
    this.spin.rotation.y = -(this.lonSpin - this.drag) * D2R; this.tilt.rotation.x = st.lat * D2R;
    const dist = st.dist * (mob ? 1.35 : 1); this.cam.position.set(0, 0, dist); this.cam.lookAt(0, 0, 0); this.cam.setViewOffset(this.w, this.h, -st.shift * this.w, mob ? -this.h * .08 : 0, this.w, this.h);
    this.stars.rotation.y = time * .004;
    // rain falls toward the ground
    if (this.streaks) { const P = this.rp, S2 = this.streaks; for (let i = 0; i < S2.length; i++) { const s = S2[i], f = (s.ph + time * s.sp) % 1, h = 1.004 + .1 * (1 - f) * st.rain + .002, d = s.d;
        P[i * 6] = d.x * (h + s.len); P[i * 6 + 1] = d.y * (h + s.len); P[i * 6 + 2] = d.z * (h + s.len); P[i * 6 + 3] = d.x * h; P[i * 6 + 4] = d.y * h; P[i * 6 + 5] = d.z * h; }
      this.rain.geometry.attributes.position.needsUpdate = true; this.rain.material.uniforms.uOp.value = .8 * st.rain; this.groupWet.children.forEach(c => { if (c.userData.o != null) c.material.opacity = c.userData.o * (.35 + .65 * st.rain); }); }
    if (this.dots) this.dots.material.uniforms.uRain.value = st.rain;
    if (this.pinPts) { this.pinPts.material.opacity = st.pins * (1 - .65 * st.split); this.pinWet.material.opacity = st.pins * (1 + .6 * st.split) * (.8 + .2 * Math.sin(time * 3)); const bk = st.beams; this.beamM.opacity = .85 * bk;
      const cp = this.cam.position, wp = new THREE.Vector3(); this.beams.forEach((b, i) => { const pulse = .75 + .25 * Math.sin(time * 2.2 + i); b.getWorldPosition(wp); const face = wp.clone().normalize().dot(cp.clone().sub(wp).normalize()); b.visible = face > .38; b.scale.set(1, Math.max(.0001, b.userData.h * bk * pulse * clamp((face - .38) / .3, 0, 1)), 1); });
      this.rings.forEach(m => { const f = (time * .5 + m.userData.ph) % 1; m.scale.setScalar(.01 + f * .07); m.material.opacity = (1 - f) * .7 * bk; }); }
    if (this.you) { const G = this.you, u = G.userData; this.youT = Math.min(1, (this.youT || 0) + dt * .8); const y = st.you * eout(this.youT);
      u.beam.material.opacity = .9 * y; u.beam.scale.set(1, .0001 + .42 * y, 1); u.glow.material.opacity = .9 * y; u.glow.scale.setScalar(.12 + .02 * Math.sin(time * 3)); u.core.material.opacity = y; u.core.scale.setScalar(.018);
      u.rings.forEach(m => { const f = (time * .45 + m.userData.ph) % 1; m.scale.setScalar(.01 + f * .16); m.material.opacity = (1 - f) * .8 * y; }); }
    this.placeTags();
    this.C.render(); }
  // HTML labels pinned to places on the globe: shown only while they face the camera
  setTags(list){ const box = document.getElementById("tags"); if (!box) return; box.innerHTML = ""; this.tags = list.map(t => { const el = document.createElement("div"); el.className = "tag" + (t.you ? " you" : ""); el.innerHTML = t.html; box.appendChild(el); return Object.assign({ el, v: vec(t.lat, t.lon, 1.01) }, t); }); }
  placeTags(){ if (!this.tags.length) return; this.scene || (this.scene = this.S); this.S.updateMatrixWorld(); const cp = this.cam.position, show = this.tagsOn !== false && this.introT == null;
    for (const t of this.tags) { const w = t.v.clone().applyMatrix4(this.spin.matrixWorld), face = w.clone().normalize().dot(cp.clone().sub(w).normalize()), p = w.clone().project(this.cam);
      const on = show && face > .3 && (!t.you || this.st.you > .5) && (t.you || !this.st.you || this.st.you < .5);
      t.el.style.opacity = on ? Math.min(1, (face - .3) / .25) : 0; t.el.style.transform = `translate(${((p.x + 1) / 2 * this.w).toFixed(1)}px,${((1 - p.y) / 2 * this.h).toFixed(1)}px)`; } }
  snapshot(){ this.C.render(); return this.cv.toDataURL("image/png"); } }
