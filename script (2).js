/* Hussein Nasef, built on the Screenery "musician" template (MIT)
   1. The name fitted edge to edge, per line.
   2. One note per tap on the metal; no pads, no generator.
   3. Liquid metal: raw WebGL raymarcher; eight blobs that fly to the eight cards,
      four shapes for the four work blocks, shadow on the page, adaptive resolution. */
(() => {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const qs = new URLSearchParams(location.search), state = qs.get('state') || '', root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, ss = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* letters */
$$('h1 .w').forEach(w => w.innerHTML = [...w.textContent].map(c => `<i>${c}</i>`).join(''));
const letters = $$('h1 i'), lt = letters.map(() => 800); let lastW = 800;
function fitName() {
  const ws = $$('h1 .w'); if (!ws.length) return;
  const pad = parseFloat(getComputedStyle(ws[0]).paddingLeft) || 0, avail = innerWidth - pad * 2;
  ws.forEach(w => {
    const was = w.style.justifyContent;
    w.style.justifyContent = 'flex-start'; w.style.fontSize = '100px';
    const a = w.firstElementChild, b = w.lastElementChild; if (!a || !b) return;
    const span = b.offsetLeft + b.offsetWidth - a.offsetLeft;
    w.style.justifyContent = was;
    if (span) w.style.fontSize = Math.min(avail / span * 100 * .99, innerHeight * .34) + 'px';
  });
}
fitName(); addEventListener('resize', fitName); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitName);

/* ---------- the instrument: eight pads, a generator, the metal ---------- */
let ac, master, wet, an, buf, on = false;
const soundBtn = $('#sound'), soundTxt = soundBtn && soundBtn.querySelector('span');
const scale = [146.83, 155.56, 196, 220, 233.08, 293.66, 311.13, 392]; /* the In scale */
const names = ['D', 'Eb', 'G', 'A', 'Bb', 'D', 'Eb', 'G'], keysK = 'ASDFGHJK';
const timbreNames = ['bell', 'reed', 'pluck', 'sub'];
let timbre = 0;

function engine() {
  if (ac) return; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ac = new AC();
  master = ac.createGain(); master.gain.value = .0001;
  const comp = ac.createDynamicsCompressor(); an = ac.createAnalyser(); an.fftSize = 512; buf = new Uint8Array(an.frequencyBinCount);
  master.connect(comp).connect(an).connect(ac.destination);
  wet = ac.createGain(); wet.gain.value = .5;
  const cvb = ac.createConvolver(), L = ac.sampleRate * 3.2, b = ac.createBuffer(2, L, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 2.6); }
  cvb.buffer = b;
  const dl = ac.createDelay(2), fb = ac.createGain(); dl.delayTime.value = .42; fb.gain.value = .42;
  wet.connect(cvb).connect(master); wet.connect(dl); dl.connect(fb).connect(dl); dl.connect(cvb);
}
function setSound(v) {
  on = v; soundBtn.setAttribute('aria-pressed', v ? 'true' : 'false');
  soundTxt.textContent = v ? 'Sound on' : 'Sound off';
  try { localStorage.setItem('hn-sound', v ? '1' : '0'); } catch (e) { }
  if (v) { engine(); if (!ac) return; ac.resume(); master.gain.cancelScheduledValues(ac.currentTime); master.gain.setTargetAtTime(.8, ac.currentTime, .06); }
  else if (ac) master.gain.setTargetAtTime(.0001, ac.currentTime, .06);
}
soundBtn && soundBtn.addEventListener('click', () => setSound(!on));

function voice(i, vel = 1) {
  if (!ac) return; const t = ac.currentTime, f = scale[i % 8] * (timbre === 3 ? .5 : timbre === 1 ? 1.5 : 1);
  const g = ac.createGain(), o = ac.createOscillator(), m = ac.createOscillator(), mg = ac.createGain(), lp = ac.createBiquadFilter();
  const dec = [1.6, 3.2, .7, 4.2][timbre]; o.type = timbre === 2 ? 'triangle' : 'sine'; o.frequency.value = f;
  m.frequency.value = f * [2.01, 1.5, 3.5, .5][timbre];
  mg.gain.setValueAtTime(f * [2.2, .8, 3, .6][timbre] * vel, t); mg.gain.exponentialRampToValueAtTime(1, t + dec * .6); m.connect(mg).connect(o.frequency);
  lp.type = 'lowpass'; lp.frequency.setValueAtTime(5200, t); lp.frequency.exponentialRampToValueAtTime(500, t + dec);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.2 * vel, t + (timbre === 3 ? .12 : .008)); g.gain.exponentialRampToValueAtTime(.0001, t + dec);
  o.connect(lp).connect(g); g.connect(master); g.connect(wet); o.start(t); m.start(t); o.stop(t + dec + .1); m.stop(t + dec + .1);
}

const env = new Float32Array(8); let level = 0, tapCount = 0;
const padsEl = $('#pads');
if (padsEl) padsEl.innerHTML = names.map((n, i) => `<button type="button" class="pad" data-i="${i}" aria-label="Pad ${i + 1}, note ${n.replace('b', ' flat')}, key ${keysK[i]}"><b>${keysK[i]}</b><span class="n">${n}</span></button>`).join('');
const padEls = $$('.pad'), padT = [];
function hit(i, v = 1) {
  engine(); if (!ac) return;
  if (!on) setSound(true);
  else if (master.gain.value < .01) { ac.resume(); master.gain.setTargetAtTime(.8, ac.currentTime, .06); }
  voice(i, v); env[i] = Math.max(env[i], v); level = Math.min(1.4, level + .5 * v);
  lt[(i * 3 + 1) % 10] = 150; lt[(i * 3 + 6) % 10] = 320; kick();
  const p = padEls[i]; if (p) { p.classList.add('hit'); clearTimeout(padT[i]); padT[i] = setTimeout(() => p.classList.remove('hit'), 140); }
}
padEls.forEach((p, i) => {
  p.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); hit(i); });
  p.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); hit(i); } });
});
addEventListener('keydown', e => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.closest && e.target.closest('input,textarea,select,[role=listbox],dialog')) return;
  if (e.key.length !== 1) return;
  const i = keysK.indexOf(e.key.toUpperCase()); if (i >= 0) hit(i);
});

/* generator */
let seed = 7, pat = [], step = -1, timer = 0, running = false, tempo = 72, dens = 5;
const stepsEl = $('#steps'), runBtn = $('#run'), timbBtn = $('#timb');
if (stepsEl) stepsEl.innerHTML = '<i></i>'.repeat(16);
const stepI = stepsEl ? [...stepsEl.children] : [];
function make() {
  const r = rng(seed * 977 + 3);
  const idx = [...Array(16).keys()].map(i => [i, r() - (i % 4 === 0 ? .35 : 0)]).sort((a, b) => a[1] - b[1]).slice(0, dens).map(x => x[0]);
  let n = Math.floor(r() * 8); pat = Array(16).fill(-1);
  idx.sort((a, b) => a - b).forEach(i => { n = clamp(n + Math.round((r() - .5) * 5), 0, 7); pat[i] = n; });
  paint();
}
function paint() { stepI.forEach((e, i) => { e.classList.toggle('n', pat[i] >= 0); e.title = pat[i] >= 0 ? names[pat[i]] : 'empty'; }); }
function tick() {
  step++; const s = step % 16; stepI.forEach((e, i) => e.classList.toggle('now', i === s));
  if (pat[s] >= 0) hit(pat[s], s % 4 === 0 ? 1 : .7);
  timer = setTimeout(tick, 60000 / tempo / 4 * (s % 2 ? .92 : 1.08));
}
function start() { clearTimeout(timer); running = true; step = -1; runBtn.setAttribute('aria-pressed', 'true'); runBtn.textContent = 'Let it rest'; if (!on) setSound(true); tick(); }
function stop() { clearTimeout(timer); running = false; runBtn.setAttribute('aria-pressed', 'false'); runBtn.textContent = 'Let it play itself'; stepI.forEach(e => e.classList.remove('now')); }
runBtn && runBtn.addEventListener('click', () => running ? stop() : start());
$('#again') && $('#again').addEventListener('click', () => { seed = (seed * 31 + 17) % 9973; make(); if (!running) start(); });
$('#timb') && $('#timb').addEventListener('click', () => { timbre = (timbre + 1) % 4; $('#timb').textContent = 'Voice: ' + timbreNames[timbre]; });
$('#tempo') && $('#tempo').addEventListener('input', e => { tempo = +e.target.value; $('#tempo-o').textContent = tempo; });
$('#dens') && $('#dens').addEventListener('input', e => { dens = +e.target.value; $('#dens-o').textContent = dens + ' in 16'; make(); });
$('#space') && $('#space').addEventListener('input', e => { const v = +e.target.value / 100; $('#space-o').textContent = e.target.value; engine(); if (wet) wet.gain.setTargetAtTime(v, ac.currentTime, .05); });
stepI.forEach((el, i) => el.addEventListener('click', () => { pat[i] = pat[i] >= 0 ? -1 : (i % 8); paint(); }));
document.addEventListener('visibilitychange', () => { if (document.hidden && running) stop(); });
make();
try { if (localStorage.getItem('hn-sound') === '1') { soundBtn.setAttribute('aria-pressed', 'true'); soundTxt.textContent = 'Sound on'; on = true; } } catch (e) { }

/* ---------- scroll ---------- */
let sC = 0, sR = 0, sE = 0, seen = true, dark = false;
const cardsEls = $$('.card'), recEls = $$('.rec'), cardsSec = $('#cards'), workSec = $('#work'), endEl = $('#end');
function measure() {
  const vh = innerHeight, c = cardsSec.getBoundingClientRect(), w = workSec.getBoundingClientRect(), e = endEl.getBoundingClientRect();
  sC = ss((vh * .92 - c.top) / (vh * .78));
  let k = 0; recEls.forEach(a => { const t = a.getBoundingClientRect().top; k += ss((vh * .8 - t) / (vh * .75)); }); sR = k;
  sE = w.bottom < vh * .35 ? 1 : 0;
  seen = c.bottom > 0 || e.top < vh;
  dark = c.bottom < vh * .45;
  root.classList.toggle('dark', dark);
  $$('.work,.how,.hello,.end').forEach(s => s.style.opacity = '');
  kick();
}
addEventListener('scroll', measure, { passive: true }); addEventListener('resize', measure);

/* ---------- metal ---------- */
const cv = $('#metal'); let gl = null, kickFn = null; function kick() { kickFn && kickFn(); }
const VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FS = `precision highp float;
uniform vec2 R;uniform float T,K,amp,ka,wob;uniform vec4 B[8];uniform vec2 mo;uniform vec3 off;uniform float sc,shd,lift;uniform mat3 M;
float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
float smin(float a,float b,float k){float x=max(k-abs(a-b),0.)/k;return min(a,b)-x*x*x*k*(1./6.);}
float blobs(vec3 p){float d=9.;for(int i=0;i<8;i++){vec4 b=B[i];d=smin(d,length(p-b.xyz)-b.w,K);}
 float w=sin(p.x*3.1+T*.9)*sin(p.y*3.7-T*.7)*sin(p.z*3.3+T*.6);return d-w*(.035+amp*.1)*wob;}
float torus(vec3 p){float a=atan(p.z,p.x);float w=.36+.1*sin(a*3.+T*.8)+.05*amp*sin(a*9.-T*5.);vec2 q=vec2(length(p.xz)-1.02,p.y+.12*sin(a*2.+T*.5));return length(q)-w;}
float twist(vec3 p){float t=p.y*.85+sin(T*.35)*.25;float c=cos(t),s=sin(t);p.xz=mat2(c,-s,s,c)*p.xz;vec3 q=abs(p)-vec3(.5,1.1,.5);return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-.2-amp*.04*sin(p.y*9.+T*4.);}
float stack(vec3 p){float d=9.;for(int i=0;i<4;i++){float f=float(i);vec3 q=p-vec3(.16*sin(T*.5+f*2.1),(f-1.5)*.58,.1*cos(T*.4+f));float r=.95-.12*abs(f-1.2);vec2 e=vec2(length(q.xz)-r+.2,abs(q.y));d=smin(d,length(vec2(max(e.x,0.),e.y))-.2-amp*.03*sin(f*2.+T*6.),.22);}return d;}
float gyro(vec3 p){float s=length(p)-1.32;vec3 q=p*2.9+vec3(T*.15,0.,T*.1);float g=abs(dot(sin(q),cos(q.yzx)))/2.9-.1-amp*.03;float a=g*.72,b=s;float k=.2;float x=max(k-abs(a-b),0.)/k;return max(a,b)+x*x*x*k/6.;}
float shape(float m,vec3 p){if(m<.5)return blobs(p);vec3 q=M*(p-off)/sc;float d=m<1.5?torus(q):m<2.5?twist(q):m<3.5?gyro(q):stack(q);return d*sc*.8;}
float map(vec3 p){if(ka<.002)return shape(mo.x,p);if(ka>.998)return shape(mo.y,p);return mix(shape(mo.x,p),shape(mo.y,p),ka);}
vec3 nrm(vec3 p){vec2 e=vec2(.0022,-.0022);return normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));}
float box(vec2 p,vec2 c,vec2 s,float b){vec2 d=abs(p-c)-s;return 1.-smoothstep(-b,b,max(d.x,d.y));}
float env(vec3 r){float v=mix(.05,.62,smoothstep(-.5,1.,r.y));v=mix(v,.015,smoothstep(.0,-.25,r.y)*.85);v=mix(v,.34,smoothstep(-.55,-1.,r.y));
 if(r.y>.02){vec2 q=r.xz/(r.y+.25);v+=2.3*box(q,vec2(-.55,.35),vec2(.42,.95),.1);v+=1.1*box(q,vec2(.95,.1),vec2(.16,1.2),.06);v+=.5*box(q,vec2(.1,-1.6),vec2(1.4,.25),.12);}
 v+=1.5*box(vec2(atan(r.x,r.z),r.y),vec2(1.45,.12),vec2(.1,.5),.04)+.8*box(vec2(atan(r.x,r.z),r.y),vec2(-1.75,.05),vec2(.2,.36),.07);
 v+=.35*box(vec2(atan(r.x,r.z),r.y),vec2(.0,-.36),vec2(1.1,.03),.02);return v*(.82+lift);}
float march(vec3 ro,vec3 rd,float t,float tm,int n,out float md){md=9.;for(int i=0;i<96;i++){if(i>=n)break;float d=map(ro+rd*t);md=min(md,d/t*6.);if(d<.0014)return t;t+=d*.9;if(t>tm)break;}return -1.;}
void main(){vec2 uv=(gl_FragCoord.xy*2.-R)/R.y;vec3 ro=vec3(0.,0.,7.),rd=normalize(vec3(uv*2.,-7.));float md;float t=march(ro,rd,4.4,9.6,90,md);
 float cov=t>0.?1.:smoothstep(1.6/R.y*4.,0.,md);
 if(t>0.){vec3 p=ro+rd*t,n=nrm(p);vec3 r=reflect(rd,n);float f=pow(1.-max(dot(n,-rd),0.),4.);float v;float m2;float t2=march(p+n*.02,r,.02,3.,18,m2);
  if(t2>0.){vec3 p2=p+r*t2;vec3 n2=nrm(p2);v=env(reflect(r,n2))*.7;}else v=env(r);
  float ao=clamp(.45+.55*map(p+n*.22)/.22,.0,1.);v*=mix(ao,1.,.35);v=mix(v*.94,v+.12,f);v+=.5*pow(max(dot(r,normalize(vec3(-.45,.75,.6))),0.),260.);
  v=v*(2.51*v+.03)/(v*(2.43*v+.59)+.14);v=pow(clamp(v,0.,1.),1./2.2);v+=(h(vec3(gl_FragCoord.xy,T))-.5)*.012;gl_FragColor=vec4(vec3(v),1.);return;}
 float sh=0.;if(shd>.01){vec3 g=ro+rd*((ro.z+1.9)/-rd.z);vec3 L=normalize(vec3(-.3,.55,1.));float s=1.,u=.35;for(int i=0;i<22;i++){float d=map(g+L*u);s=min(s,.5+.5*d/(.22*u));if(s<.0)break;u+=clamp(d,.08,.5);if(u>4.6)break;}s=max(s,0.);s=s*s*(3.-2.*s);sh=(1.-s)*shd;}
 float a=mix(sh,1.,cov);gl_FragColor=vec4(vec3(.4)*cov,a);}`;
function boot() {
  gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: qs.has('shot') }); if (!gl) return;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(o)); return null; } return o; };
  const v = sh(gl.VERTEX_SHADER, VS), f = sh(gl.FRAGMENT_SHADER, FS); if (!v || !f) return; const P = gl.createProgram(); gl.attachShader(P, v); gl.attachShader(P, f); gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) return; gl.useProgram(P);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(P, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(P, 'a'), 2, gl.FLOAT, false, 0, 0); gl.disable(gl.BLEND);
  const u = {}; ['R', 'T', 'K', 'amp', 'ka', 'wob', 'B', 'mo', 'off', 'sc', 'shd', 'lift', 'M'].forEach(n => u[n] = gl.getUniformLocation(P, n));
  let W = 0, H = 0, q = Math.min(devicePixelRatio || 1, 1.25), run = false, last = 0, T = 3, cP = 0, cR = 0, px = 0, py = 0, sx = 0, sy = 0, intro = calm ? 1 : 0, slow = 0;
  const size = () => { W = cv.clientWidth; H = cv.clientHeight; cv.width = Math.round(W * q); cv.height = Math.round(H * q); gl.viewport(0, 0, cv.width, cv.height); kick(); };
  kickFn = () => { if (!run && seen && !document.hidden) { run = true; last = performance.now(); requestAnimationFrame(frame); } };
  addEventListener('resize', size); document.addEventListener('visibilitychange', kick);
  addEventListener('pointermove', e => { px = e.clientX / innerWidth * 2 - 1; py = 1 - e.clientY / innerHeight * 2; }, { passive: true });
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); root.classList.remove('gl'); seen = false; kickFn = null; measure(); });
  const jit = [...Array(8)].map((_, i) => { const r = rng(i * 71 + 9); return [r() * 6.28, r() * 6.28, .5 + r() * .6, r()]; }); const bl = new Float32Array(32);
  function frame(now) {
    if (!seen || document.hidden) { run = false; return; } const raw = now - last, dt = Math.min(.05, Math.max(0, raw / 1000)); last = now;
    if (raw < 200) { if (raw > 24) slow++; else slow = Math.max(0, slow - .4); if (slow > 24 && q > .55) { q *= .85; slow = 0; size(); } }
    if (!calm) T += dt * (1 + level * .8); intro = Math.min(1, intro + dt * .9); const e0 = 1 - Math.pow(1 - intro, 3);
    const k = calm ? 1 : 1 - Math.exp(-dt * 7); cP += (sC - cP) * k; cR += (sR - cR) * k;
    if (!calm) { sx += (px - sx) * (1 - Math.exp(-dt * 4)); sy += (py - sy) * (1 - Math.exp(-dt * 4)); }
    if (sE) { cP = 0; cR = 0; }
    level *= Math.exp(-dt * 2.2); let a = level; a = Math.min(1.2, a);
    for (let i = 0; i < 8; i++) env[i] *= Math.exp(-dt * 3.2);
    { const nw = Math.round(800 - 150 * Math.min(1, level)); if (nw !== lastW) { lastW = nw; letters.forEach(el => el.style.setProperty('--w', nw)); } }
    const asp = W / H, port = asp < .86, small = W <= 860; const wx = x => (x / W * 2 - 1) * 2 * asp, wy = y => (1 - y / H * 2) * 2;
    const tp = ss(cP), big = (port ? Math.min(1, asp * 1.5) : 1) * (sE ? .74 : 1), hy = sE ? .32 : port ? .26 : 0;
    const rects = tp > .02 ? cardsEls.map(p => p.getBoundingClientRect()) : null;
    for (let i = 0; i < 8; i++) {
      const j = jit[i], an2 = T * .32 * j[2] + j[0], an3 = T * .25 * j[2] + j[1], rr = (.52 + .12 * Math.sin(T * .5 + i) + a * .28 + (env[i]) * .35) * big; let x = Math.cos(an2) * Math.cos(an3) * rr + sx * .12, y = Math.sin(an3) * rr * .9 + hy + sy * .1, z = Math.sin(an2) * rr * .8, r = (.5 + .22 * j[3]) * big * e0;
      if (i === 0) { x *= .2; y = hy + (y - hy) * .2; z *= .2; r = .86 * big * e0; }
      if (rects && rects[i]) { const b = rects[i], cx = wx(b.left + b.width / 2), cy = wy(b.top + b.height * (small ? .42 : .45)), rad = Math.min(b.width / H * 4 * .5 * .3, b.height / H * 4 * .5 * .34, .42); const t = ss(clamp(tp * 1.5 - i * .06)); const e = env[i]; x = mix(x, cx + (calm ? 0 : Math.sin(T * 1.1 + i * 1.3) * .03), t); y = mix(y, cy + (calm ? 0 : Math.sin(T * .9 + i * .9) * .05) + e * .22, t); z = mix(z, e * .5, t); r = mix(r, rad * (1 + e * .28), t); }
      bl[i * 4] = x; bl[i * 4 + 1] = y; bl[i * 4 + 2] = z; bl[i * 4 + 3] = Math.max(.001, r);
    }
    const ri = clamp(cR, 0, recEls.length), fl = Math.floor(ri), fr = ss(ri - fl), A = fl % 4, Bm = (fl + 1) % 4;
    const side = small ? 0 : (W <= 1024 ? 1.14 : .98) * asp; const sideOf = n => n % 2 ? -side : side; const ox = ri < 1 ? mix(0, sideOf(1), fr) : mix(sideOf(fl), sideOf(Math.min(4, fl + 1)), fr), oy = small ? .95 : 0;
    const rx = .35 + sy * .25 + Math.sin(T * .3) * .1, ry = T * .28 + sx * .5 + ri * 1.7, cx = Math.cos(rx), sxn = Math.sin(rx), cy = Math.cos(ry), syn = Math.sin(ry);
    gl.uniform2f(u.R, cv.width, cv.height); gl.uniform1f(u.T, T); gl.uniform1f(u.K, mix(.62 * big, .2, tp)); gl.uniform1f(u.amp, a); gl.uniform1f(u.wob, mix(1, .25, tp)); gl.uniform1f(u.ka, fr); gl.uniform4fv(u.B, bl); gl.uniform2f(u.mo, A, Bm); gl.uniform3f(u.off, ox, oy, 0); gl.uniform1f(u.sc, small ? Math.min(.6, asp * 1.15) : Math.min(1.12, asp * .59)); gl.uniform1f(u.shd, (1 - tp) * .42 * (sE ? 0 : 1) + clamp(ri) * .3); gl.uniform1f(u.lift, .18 * (1 - tp) + .1 * clamp(ri)); gl.uniformMatrix3fv(u.M, false, [cy, sxn * syn, -cx * syn, 0, cx, sxn, syn, -sxn * cy, cx * cy]);
    gl.drawArrays(gl.TRIANGLES, 0, 3); if (!root.classList.contains('gl')) { root.classList.add('gl'); measure(); }
    const still = Math.abs(sC - cP) < .002 && Math.abs(sR - cR) < .002 && level < .02 && Math.max(...env) < .02; if (calm && still && intro >= 1) { run = false; return; } requestAnimationFrame(frame);
  }
  size();
}
if (!qs.has('nogl')) boot(); measure();

/* one note per tap on the metal, and a swell under it */
cv.addEventListener('pointerdown', e => { if (e.button) return; tapCount++; hit(tapCount % 8, .9); });
cv.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tapCount++; hit(tapCount % 8, .9); } });
cv.tabIndex = 0; cv.setAttribute('role', 'button'); cv.setAttribute('aria-label', 'Play a note');

/* cards get a note too, so the section is not silent */
cardsEls.forEach((c, i) => c.addEventListener('pointerenter', () => { lt[(i * 3 + 1) % 10] = 240; }));

/* ---------- states ---------- */
const to = (s, y = 0) => requestAnimationFrame(() => { root.style.scrollBehavior = 'auto'; scrollTo(0, $(s).getBoundingClientRect().top + scrollY + y * innerHeight); measure(); });
if (state === 'cards') to('#cards', .2);
if (state === 'record') to(`.rec[data-r="${clamp(+qs.get('n') || 0, 0, 3)}"]`, .35);
if (state === 'hello') to('#hello');
})();
