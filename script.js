/* Hussein Nasef, built on the Screenery "musician" template (MIT)
   1. Instrument: eight pads, a seeded 16-step generator and a small WebAudio engine (off until asked).
   2. The name fitted edge to edge, a start-date calendar and the ask form.
   3. Liquid metal: raw WebGL raymarcher; eight blobs, four shapes, shadow on the page, adaptive resolution. */
(() => {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const qs = new URLSearchParams(location.search), state = qs.get('state') || '', root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, ss = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* letters */
$$('h1 .w').forEach(w => w.innerHTML = [...w.textContent].map(c => `<i>${c}</i>`).join(''));
const letters = $$('h1 i'), lw = letters.map(() => 800), lt = letters.map(() => 800);
/* the name, edge to edge: measure each line at 100px and set one size that fills the window */
function fitName() {
  const h1 = $('#h1'), ws = $$('h1 .w'); if (!ws.length) return;
  const was = ws.map(w => w.style.justifyContent);
  ws.forEach(w => w.style.justifyContent = 'flex-start');
  h1.style.setProperty('--name', '100px');
  const pad = parseFloat(getComputedStyle(ws[0]).paddingLeft) || 0, avail = innerWidth - pad * 2;
  let span = 0;
  ws.forEach(w => { const a = w.firstElementChild, b = w.lastElementChild; if (a && b) span = Math.max(span, b.offsetLeft + b.offsetWidth - a.offsetLeft); });
  ws.forEach((w, i) => w.style.justifyContent = was[i]);
  if (!span) return;
  h1.style.setProperty('--name', Math.min(avail / span * 100 * .998, innerHeight * .34) + 'px');
}
fitName(); addEventListener('resize', fitName); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitName);

/* ---------- sound ---------- */
let ac, master, wet, an, buf, on = false;
const sBtn = $('#sound');
function engine() {
  if (ac) return; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ac = new AC(); master = ac.createGain(); master.gain.value = .0001;
  const comp = ac.createDynamicsCompressor(); an = ac.createAnalyser(); an.fftSize = 512; buf = new Uint8Array(an.frequencyBinCount); master.connect(comp).connect(an).connect(ac.destination);
  wet = ac.createGain(); wet.gain.value = .5; const cv = ac.createConvolver(), L = ac.sampleRate * 3.2, b = ac.createBuffer(2, L, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 2.6); } cv.buffer = b;
  const dl = ac.createDelay(2), fb = ac.createGain(); dl.delayTime.value = .42; fb.gain.value = .42; wet.connect(cv).connect(master); wet.connect(dl); dl.connect(fb).connect(dl); dl.connect(cv);
}
function setSound(v) { on = v; sBtn.setAttribute('aria-pressed', v); $('span', sBtn).textContent = v ? 'Sound is on' : 'Sound is off'; if (v) { engine(); if (!ac) return; ac.resume(); master.gain.cancelScheduledValues(ac.currentTime); master.gain.setTargetAtTime(.8, ac.currentTime, .06); } else if (ac) master.gain.setTargetAtTime(.0001, ac.currentTime, .06); }
sBtn.addEventListener('click', () => setSound(!on));
const scale = [146.83, 155.56, 196, 220, 233.08, 293.66, 311.13, 392]; // D, E flat, G, A, B flat: the In scale
const names = ['D', 'Eb', 'G', 'A', 'Bb', 'D', 'Eb', 'G'], keysK = 'ASDFGHJK';
let timbre = 0;
function voice(i, vel = 1) {
  if (!on || !ac) return; const t = ac.currentTime, f = scale[i] * (timbre === 3 ? .5 : timbre === 1 ? 1.5 : 1), g = ac.createGain(), o = ac.createOscillator(), m = ac.createOscillator(), mg = ac.createGain(), lp = ac.createBiquadFilter();
  const dec = [1.6, 3.2, .7, 4.2][timbre]; o.type = timbre === 2 ? 'triangle' : 'sine'; o.frequency.value = f; m.frequency.value = f * [2.01, 1.5, 3.5, .5][timbre]; mg.gain.setValueAtTime(f * [2.2, .8, 3, .6][timbre] * vel, t); mg.gain.exponentialRampToValueAtTime(1, t + dec * .6); m.connect(mg).connect(o.frequency);
  lp.type = 'lowpass'; lp.frequency.setValueAtTime(5200, t); lp.frequency.exponentialRampToValueAtTime(500, t + dec); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.2 * vel, t + (timbre === 3 ? .12 : .008)); g.gain.exponentialRampToValueAtTime(.0001, t + dec);
  o.connect(lp).connect(g); g.connect(master); g.connect(wet); o.start(t); m.start(t); o.stop(t + dec + .1); m.stop(t + dec + .1);
}
const env = new Float32Array(8), vel = new Float32Array(8); let level = 0;
const pads = $('#pads'); pads.innerHTML = names.map((n, i) => `<button type="button" class="pad" data-i="${i}" aria-label="Drop ${i + 1}, note ${n.replace('b', ' flat')}, key ${keysK[i]}"><span class="dot" aria-hidden="true"></span><span><b>${keysK[i]}</b>${n}</span></button>`).join('');
const padEls = $$('.pad'), hitT = [];
function hit(i, v = 1) { voice(i, v); env[i] = Math.max(env[i], v); level = Math.min(1.4, level + .5 * v); lt[(i * 3 + 1) % 10] = 150; lt[(i * 3 + 6) % 10] = 320; const p = padEls[i]; p.classList.add('hit'); clearTimeout(hitT[i]); hitT[i] = setTimeout(() => p.classList.remove('hit'), 130); kick(); }
padEls.forEach((p, i) => { p.addEventListener('pointerdown', e => { if (e.button) return; hit(i); }); p.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); hit(i); } }); });
addEventListener('keydown', e => { if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.closest('input,textarea,[role=listbox],dialog')) return; const i = keysK.indexOf(e.key.toUpperCase()); if (i >= 0 && e.key.length === 1) hit(i); });

/* generator */
let seed = 7, pat = [], step = -1, timer = 0, running = false, tempo = 72, dens = 5, barsLeft = -1, hearing = null;
const stepEl = $('#steps'); stepEl.innerHTML = '<i></i>'.repeat(16); const stepI = [...stepEl.children];
function make() { const r = rng(seed * 977 + 3); const idx = [...Array(16).keys()].map(i => [i, r() - (i % 4 === 0 ? .35 : 0)]).sort((a, b) => a[1] - b[1]).slice(0, dens).map(x => x[0]); let n = Math.floor(r() * 8); pat = Array(16).fill(-1); idx.sort((a, b) => a - b).forEach(i => { n = clamp(n + Math.round((r() - .5) * 5), 0, 7); pat[i] = n; }); stepI.forEach((e, i) => e.classList.toggle('n', pat[i] >= 0)); }
make();
function tick() { step++; const s = step % 16; stepI.forEach((e, i) => e.classList.toggle('now', i === s)); if (pat[s] >= 0) hit(pat[s], s % 4 === 0 ? 1 : .7); if (barsLeft > 0 && s === 15 && --barsLeft === 0) return stop(); timer = setTimeout(tick, 60000 / tempo / 4 * (s % 2 ? .92 : 1.08)); }
const run = $('#run');
function start(bars = -1) { clearTimeout(timer); running = true; barsLeft = bars; step = -1; run.setAttribute('aria-pressed', 'true'); run.textContent = 'Let it rest'; tick(); }
function stop() { clearTimeout(timer); running = false; run.setAttribute('aria-pressed', 'false'); run.textContent = 'Let it play itself'; stepI.forEach(e => e.classList.remove('now')); if (hearing) { hearing.setAttribute('aria-pressed', 'false'); hearing.textContent = 'Hear eight bars'; hearing = null; } }
run.addEventListener('click', () => running ? stop() : start());
$('#again').addEventListener('click', () => { seed = (seed * 31 + 17) % 9973; make(); if (!running) start(2); });
$('#tempo').addEventListener('input', e => { tempo = +e.target.value; $('#tempo-o').textContent = tempo; });
$('#dens').addEventListener('input', e => { dens = +e.target.value; $('#dens-o').textContent = dens + ' in 16'; make(); });
const recs = [{ s: 11, t: 0, b: 66, d: 6 }, { s: 23, t: 1, b: 52, d: 4 }, { s: 42, t: 2, b: 104, d: 9 }, { s: 5, t: 3, b: 48, d: 3 }];
$$('.hear').forEach(b => { b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => { if (hearing === b) return stop(); if (hearing) stop(); const r = recs[b.dataset.r]; seed = r.s; timbre = r.t; tempo = r.b; dens = r.d; $('#tempo').value = tempo; $('#tempo-o').textContent = tempo; $('#dens').value = dens; $('#dens-o').textContent = dens + ' in 16'; make(); if (!on) setSound(true); start(8); hearing = b; b.setAttribute('aria-pressed', 'true'); b.textContent = 'Stop'; }); });
document.addEventListener('visibilitychange', () => { if (document.hidden && running) stop(); });

/* ---------- calendar ---------- */
const DAY = 864e5, U = (y, m, d) => Date.UTC(y, m - 1, d);
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const now = new Date(), today = U(now.getFullYear(), now.getMonth() + 1, now.getDate());
const months = [0, 1, 2, 3].map(i => { const d = new Date(today); d.setUTCMonth(d.getUTCMonth() + i); return [d.getUTCFullYear(), d.getUTCMonth() + 1, MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear()]; });
const busy = {}; /* nights already taken, as U(2027, 1, 8): 'a client'. Empty until there is a real one. */
const kinds = ['A campaign', 'Ad copy', 'Content', 'A song', 'A slogan', 'A film story', 'A website', 'Something else'];
let kind = 0, mon = 0, night = null;
function closed(t) {
  if (t < today + 7 * DAY) return 'inside a week';
  const dw = new Date(t).getUTCDay(); if (dw === 5 || dw === 6) return 'weekend';
  for (const k in busy) if (Math.abs(t - k) / DAY <= 1) return 'busy';
  return '';
}
function grid() {
  const [y, m, n] = months[mon]; $('#month').textContent = n; $('#prev').disabled = mon === 0; $('#next').disabled = mon === months.length - 1; const first = (new Date(U(y, m, 1)).getUTCDay() + 6) % 7, len = new Date(U(y, m + 1, 0)).getUTCDate(); let h = '<span></span>'.repeat(first), open = 0;
  for (let d = 1; d <= len; d++) { const t = U(y, m, d), c = closed(t); if (!c) open++; h += `<button type="button" class="d" data-t="${t}" ${c ? 'disabled' : ''} aria-pressed="${night === t}" aria-label="${d} ${n}${c ? ', ' + c : ', open'}">${d}</button>`; }
  $('#grid').innerHTML = h; $$('#grid .d:not(:disabled)').forEach(b => b.addEventListener('click', () => { night = +b.dataset.t; grid(); $(`#grid [data-t="${night}"]`).focus(); err('night', ''); }));
  $('#why').textContent = `${open} open ${open === 1 ? 'night' : 'nights'} in ${n.split(' ')[0]}. Fridays and Saturdays stay closed, and the next seven nights are gone already. Pick the night you want to start.`;
  sum();
}
const nd = t => { const x = new Date(t); return `${DOW[x.getUTCDay()]} ${x.getUTCDate()} ${MON[x.getUTCMonth()]}`; };
const has = () => $$('[name=has]:checked').map(x => x.value);
function sum() { if (night && closed(night)) night = null; const h = has(); $('#sum').textContent = !night ? 'No night chosen yet.' : `${nd(night)}, ${kinds[kind].toLowerCase()}. ${h.length ? h.join(', ') + '.' : 'Nothing ticked yet.'}`; }
$$('[name=has]').forEach(x => x.addEventListener('change', sum));
$('#prev').addEventListener('click', () => { mon = Math.max(0, mon - 1); grid(); }); $('#next').addEventListener('click', () => { mon = Math.min(months.length - 1, mon + 1); grid(); });
$('#grid').addEventListener('keydown', e => { const k = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key], c = e.target.closest('.d'); if (!k || !c) return; e.preventDefault(); let t = +c.dataset.t; for (let g = 0; g < 31; g++) { t += k * DAY; const el = $(`#grid [data-t="${t}"]`); if (!el) return; if (!el.disabled) return el.focus(); } });
const kb = $('#kind'), ku = $('#kindl'); let ki = 0; ku.innerHTML = kinds.map((c, i) => `<li role="option" id="k${i}" aria-selected="${!i}">${c}</li>`).join(''); const kli = $$('li', ku); $('span', kb).textContent = kinds[0];
const mark = i => { ki = (i + kli.length) % kli.length; kli.forEach((l, j) => l.classList.toggle('on', j === ki)); ku.setAttribute('aria-activedescendant', 'k' + ki); }, openK = () => { ku.hidden = false; kb.setAttribute('aria-expanded', 'true'); mark(kind); ku.focus(); }, closeK = f => { ku.hidden = true; kb.setAttribute('aria-expanded', 'false'); f && kb.focus(); }, setK = (i, f = true) => { kind = i; $('span', kb).textContent = kinds[i]; kli.forEach((l, j) => l.setAttribute('aria-selected', j === i)); closeK(f); sum(); };
kb.addEventListener('click', () => ku.hidden ? openK() : closeK()); kli.forEach((l, i) => { l.addEventListener('click', () => setK(i)); l.addEventListener('pointermove', () => mark(i)); }); ku.addEventListener('keydown', e => { if (e.key === 'ArrowDown') mark(ki + 1); else if (e.key === 'ArrowUp') mark(ki - 1); else if (e.key === 'Enter' || e.key === ' ') setK(ki); else if (e.key === 'Escape') closeK(true); else if (e.key === 'Tab') return closeK(); else return; e.preventDefault(); }); ku.addEventListener('blur', () => setTimeout(() => closeK(), 120));
function err(id, m) { const e = $('#' + id + '-err'), f = $('#' + id); e.textContent = m; e.hidden = !m; if (f) m ? f.setAttribute('aria-invalid', 'true') : f.removeAttribute('aria-invalid'); return !m; }
const vB = () => err('brief', $('#brief').value.trim().length > 7 ? '' : 'A line about it. What it is, and when it has to be ready.'), vW = () => err('who', $('#who').value.trim().length > 1 ? '' : 'A name to answer to.'), vD = () => err('night', night ? '' : 'Choose an open night on the calendar.');
$('#brief').addEventListener('blur', e => e.target.value && vB()); $('#who').addEventListener('blur', e => e.target.value && vW());
/* open on the first month that still has a night free */
for (let i = 0; i < months.length; i++) { const [y, m] = months[i], len = new Date(U(y, m + 1, 0)).getUTCDate(); let any = false; for (let d = 1; d <= len && !any; d++) any = !closed(U(y, m, d)); if (any) { mon = i; break; } }
grid();
const WA = 'https://wa.me/201270193544?text=';
const go = $('#go');
function submit() {
  $('#note').hidden = true; const a = vD(), b = vB(), c = vW(); if (!(a && b && c)) { (!a ? $('#grid .d:not(:disabled)') : !b ? $('#brief') : $('#who'))?.focus({ preventScroll: !!state }); return; }
  const h = has(), line = `Hello Hussein. I would like to start on ${nd(night)}.\n${kinds[kind]}\n${$('#brief').value.trim()}\n${h.length ? 'In ' + h.join(' and ') : ''}\n${$('#who').value.trim()}`;
  const url = WA + encodeURIComponent(line);
  $('#ok-a').href = url; $('#ok-h').textContent = nd(night);
  $('#ok-p').textContent = `${kinds[kind]}.${h.length ? ' ' + h.join(', ') + '.' : ''} WhatsApp opens with this in it. Nothing is held until he answers.`;
  $('#f').style.display = 'none'; $('#ok').hidden = false; $('#ok').focus({ preventScroll: true });
  window.open(url, '_blank', 'noopener');
}
$('#f').addEventListener('submit', e => { e.preventDefault(); submit(); });

/* ---------- scroll ---------- */
let sH = 0, sP = 0, sR = 0, sE = 0, seen = true; const G = { silver: [210, 212, 214], black: [11, 12, 13], snow: [236, 237, 237] }; let ground = G.silver;
const recEl = $$('.rec'), playEl = $('#play'), endEl = $('#end'), recBox = $('#records');
function measure() {
  const vh = innerHeight, p = playEl.getBoundingClientRect(), r = recBox.getBoundingClientRect(), e = endEl.getBoundingClientRect();
  sP = ss((vh * .9 - p.top) / (vh * .8)); let k = 0; recEl.forEach(a => { const t = a.getBoundingClientRect().top; k += ss((vh * .8 - t) / (vh * .75)); const o = clamp((.55 - t / vh) / .4) * clamp((a.getBoundingClientRect().bottom / vh - .84) / .14); a.firstElementChild.style.opacity = root.classList.contains('gl') ? o : ''; a.firstElementChild.style.visibility = o < .01 && root.classList.contains('gl') ? 'hidden' : ''; }); sR = k; sE = r.bottom < 0 ? 1 : 0; seen = r.bottom > 0 || e.top < vh;
  const c1 = G.silver.map((v, i) => mix(v, G.black[i], sP)), c2 = c1.map((v, i) => mix(v, G.snow[i], clamp(sR))); ground = sE ? G.black : c2; root.style.setProperty('--ground', `rgb(${ground.map(Math.round)})`);
  const pt = $('.play-top'); pt.style.opacity = root.classList.contains('gl') ? clamp((sP - .75) / .2) * clamp(1 - sR * 4) : '';
  root.classList.toggle('dark', ground[0] < 110);
  const po = root.classList.contains('gl') ? clamp(1 - sR * 4) : ''; pads.style.opacity = po; stepEl.style.opacity = po; $('.mid').style.opacity = $('.hero nav').style.opacity = clamp(1 - sP * 3); kick();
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
  let W = 0, H = 0, q = Math.min(devicePixelRatio || 1, 1.25), run = false, last = 0, T = 3, cP = 0, cR = 0, px = 0, py = 0, sx = 0, sy = 0, intro = calm ? 1 : 0, slow = 0, fast = 0;
  const size = () => { W = cv.clientWidth; H = cv.clientHeight; cv.width = Math.round(W * q); cv.height = Math.round(H * q); gl.viewport(0, 0, cv.width, cv.height); kick(); };
  kickFn = () => { if (!run && seen && !document.hidden) { run = true; last = performance.now(); requestAnimationFrame(frame); } };
  addEventListener('resize', size); document.addEventListener('visibilitychange', kick); addEventListener('pointermove', e => { px = e.clientX / innerWidth * 2 - 1; py = 1 - e.clientY / innerHeight * 2; }, { passive: true }); cv.addEventListener('webglcontextlost', e => { e.preventDefault(); root.classList.remove('gl'); seen = false; kickFn = null; measure(); });
  const jit = [...Array(8)].map((_, i) => { const r = rng(i * 71 + 9); return [r() * 6.28, r() * 6.28, .5 + r() * .6, r()]; }); const bl = new Float32Array(32);
  function frame(now) {
    if (!seen || document.hidden) { run = false; return; } const raw = now - last, dt = Math.min(.05, raw / 1000); last = now;
    if (raw < 200) { if (raw > 24) slow++; else slow = Math.max(0, slow - .4); if (slow > 24 && q > .55) { q *= .85; slow = 0; size(); } }
    if (!calm) T += dt * (1 + level * .8); intro = Math.min(1, intro + dt * .9); const e0 = 1 - Math.pow(1 - intro, 3);
    const k = calm ? 1 : 1 - Math.exp(-dt * 7); cP += (sP - cP) * k; cR += (sR - cR) * k; if (!calm) { sx += (px - sx) * (1 - Math.exp(-dt * 4)); sy += (py - sy) * (1 - Math.exp(-dt * 4)); }
    if (sE) { cP = 0; cR = 0; }
    level *= Math.exp(-dt * 2.2); let a = level; if (on && an) { an.getByteFrequencyData(buf); let s = 0; for (let i = 1; i < 60; i++) s += buf[i]; a = Math.max(a * .6, s / 59 / 130); } a = Math.min(1.2, a);
    for (let i = 0; i < 8; i++) env[i] *= Math.exp(-dt * 3.2);
    // letters: weight wave plus hits
    if (scrollY < innerHeight) letters.forEach((el, i) => { const base = calm ? 800 : 800 - 130 * (.5 + .5 * Math.sin(T * .8 - i * .7)); lt[i] += (base - lt[i]) * (1 - Math.exp(-dt * 3)); lw[i] += (lt[i] - lw[i]) * (1 - Math.exp(-dt * 16)); el.style.setProperty('--w', Math.round(lw[i])); });
    const asp = W / H, port = asp < .86, small = W <= 860; const wx = x => (x / W * 2 - 1) * 2 * asp, wy = y => (1 - y / H * 2) * 2;
    // blobs: cluster (hero, end) to one per pad
    const tp = ss(cP), big = (port ? Math.min(1, asp * 1.5) : 1) * (sE ? .74 : 1), hy = sE ? .32 : port ? .28 : 0;
    const rects = tp > .02 ? padEls.map(p => p.getBoundingClientRect()) : null;
    for (let i = 0; i < 8; i++) {
      const j = jit[i], an2 = T * .32 * j[2] + j[0], an3 = T * .25 * j[2] + j[1], rr = (.52 + .12 * Math.sin(T * .5 + i) + a * .28 + (env[i]) * .35) * big; let x = Math.cos(an2) * Math.cos(an3) * rr + sx * .12, y = Math.sin(an3) * rr * .9 + hy + sy * .1, z = Math.sin(an2) * rr * .8, r = (.5 + .22 * j[3]) * big * e0;
      if (i === 0) { x *= .2; y = hy + (y - hy) * .2; z *= .2; r = .86 * big * e0; }
      if (rects) { const b = rects[i], cx = wx(b.left + b.width / 2), cy = wy(b.top + b.height * (small ? .4 : .42)), rad = Math.min(b.width / H * 4 * .5 * .62, b.height / H * 4 * .5 * .5, .5); const t = ss(clamp(tp * 1.5 - i * .06)); const e = env[i]; x = mix(x, cx + (calm ? 0 : Math.sin(T * 1.1 + i * 1.3) * .03), t); y = mix(y, cy + (calm ? 0 : Math.sin(T * .9 + i * .9) * .05) + e * .22, t); z = mix(z, e * .5, t); r = mix(r, rad * (1 + e * .28), t); }
      bl[i * 4] = x; bl[i * 4 + 1] = y; bl[i * 4 + 2] = z; bl[i * 4 + 3] = Math.max(.001, r);
    }
    const ri = clamp(cR, 0, 4), fl = Math.min(3, Math.floor(ri)), fr = ss(ri - fl), A = fl, Bm = Math.min(4, fl + 1);
    // where a record's shape sits
    const side = small ? 0 : (W <= 1024 ? 1.14 : .98) * asp; const sideOf = n => n % 2 ? -side : side; const ox = ri < 1 ? mix(0, sideOf(1), fr) : mix(sideOf(fl), sideOf(Math.min(4, fl + 1)), fr), oy = small ? .95 : 0;
    const rx = .35 + sy * .25 + Math.sin(T * .3) * .1, ry = T * .28 + sx * .5 + ri * 1.7, cx = Math.cos(rx), sxn = Math.sin(rx), cy = Math.cos(ry), syn = Math.sin(ry);
    gl.uniform2f(u.R, cv.width, cv.height); gl.uniform1f(u.T, T); gl.uniform1f(u.K, mix(.62 * big, .14, tp)); gl.uniform1f(u.amp, a); gl.uniform1f(u.wob, mix(1, .25, tp)); gl.uniform1f(u.ka, ri >= 4 ? 1 : fr); gl.uniform4fv(u.B, bl); gl.uniform2f(u.mo, A, Bm); gl.uniform3f(u.off, ox, oy, 0); gl.uniform1f(u.sc, small ? Math.min(.6, asp * 1.15) : Math.min(1.12, asp * .59)); gl.uniform1f(u.shd, (1 - tp) * .42 * (sE ? 0 : 1) + clamp(ri) * .3); gl.uniform1f(u.lift, .18 * (1 - tp) + .1 * clamp(ri)); gl.uniformMatrix3fv(u.M, false, [cy, sxn * syn, -cx * syn, 0, cx, sxn, syn, -sxn * cy, cx * cy]);
    gl.drawArrays(gl.TRIANGLES, 0, 3); if (!root.classList.contains('gl')) { root.classList.add('gl'); measure(); }
    const still = Math.abs(sP - cP) < .002 && Math.abs(sR - cR) < .002 && level < .02 && Math.max(...env) < .02; if (calm && still && intro >= 1) { run = false; return; } requestAnimationFrame(frame);
  }
  size();
}
if (!qs.has('nogl')) boot(); measure();

/* ---------- states ---------- */
const to = (s, y = 0) => requestAnimationFrame(() => { root.style.scrollBehavior = 'auto'; scrollTo(0, $(s).getBoundingClientRect().top + scrollY + y * innerHeight); measure(); });
if (state === 'play') { to('#play', .6); setTimeout(() => { run.click(); }, 700); }
if (state === 'record') to(`.rec[data-r="${clamp(+qs.get('n') || 0, 0, 3)}"]`, .35);
if (state === 'hold') to('#hold');
})();
