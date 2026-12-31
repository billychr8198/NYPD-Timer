/* PRECINCT 60
   The timer never counts down a variable. It stores the exact finish time and
   asks the device clock how much is left, so slow background tabs cannot drift. */
(function () {
'use strict';

const $  = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const GOAL = 84, HALF = 50;
const embed = new URLSearchParams(location.search).has('embed') && top !== window;   // shown inside The Magic of America
if(embed) document.documentElement.classList.add('embed');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2,'0');

/* ---------- one list of 84 files, one shape ---------- */
const FILES = [
  ...CASE_FILES.map(c => ({
    id:c.id, set:'case', title:c.title, hook:c.hook, year:c.year || '', tag:c.category, era:c.era,
    img:c.img, thumb:`assets/img/cases/thumb/case-${pad(c.id)}.webp`,
    sections:[['How it began',c.background],['What happened',c.incident],['The investigation',c.investigation],['What changed',c.aftermath]]
  })),
  ...FINEST.map(f => {
    const pic = f.photo !== false;
    return Object.assign({}, f, {
      tag:FINEST_SETS.find(s => s.key === f.set).name, era:f.set,
      img:pic ? `assets/img/finest/file-${f.id}.webp` : null,
      thumb:pic ? `assets/img/finest/file-${f.id}-s.webp` : null });
  })
];
const fileBy = id => FILES[id - 1];
const picture = (f, cls, big) => f.img
  ? `<img class="${cls}" src="${big ? f.img : f.thumb}" alt="" ${big ? '' : 'loading="lazy"'}>`
  : `<div class="${cls} plate"><b>${esc(f.plate)}</b></div>`;

/* ---------- state ----------
   Every patrol is one record in the log, and the hours are the sum of the records. Two devices can then never
   overwrite each other, and one patrol on two devices counts once. The Magic of America reads the same records.
     seg: start and end times (ms)   f: finished to the end   g: general focus, not counted in The Magic of America
     k, kd: the task there and its day   x: name   c, p: category and course there   u: last change            */
const KEY = 'precinct60-v4', ACCT = 'precinct60-account', OLD = 'precinct60.v3', MIN = 60000, HOUR = 36e5;
const MODE = { focus:'patrol', short:'coffee', long:'tour' };          // name in the records : name on the page
const DEFAULTS = { patrol:60, coffee:10, tour:40, cycle:4, autoBreak:false, autoWork:false, sound:true, vol:80, repeat:2, notify:false, goal:2, noMotion:false, muted:false };
const LIMITS = { patrol:[1,180], coffee:[1,60], tour:[1,120], cycle:[1,12], vol:[0,100], repeat:[1,5], goal:[1,16] };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const uid = () => 'p6_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5) + 'n';
const ls = k => { try { return localStorage.getItem(k); } catch(e){ return null; } };
const put = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch(e){ return false; } };
const jsonOf = t => { try { return JSON.parse(t); } catch(e){ return null; } };
let acct = jsonOf(ls(ACCT)), wiping = false, saveT = null;
const slot = () => acct ? `${KEY}-u-${acct.uid}` : KEY;

const dayKey = (t = Date.now()) => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate()); };
const segMs = g => { let m = 0; for(let i = 0; i+1 < g.length; i += 2) m += Math.max(0, g[i+1] - g[i]); return m; };
const text = (v, n) => String(v == null ? '' : v).slice(0, n);
const cleanSegs = g => { const o = []; if(Array.isArray(g)) for(let i = 0; i+1 < g.length && o.length < 400; i += 2) if(+g[i] > 0 && +g[i+1] >= +g[i]) o.push(+g[i], +g[i+1]); return o; };
const cleanDays = d => { const o = {}; for(const [k, v] of Object.entries(d || {})) if(/^\d{4}-\d\d-\d\d$/.test(k) && v) o[k] = { ms:Math.max(0, +v.ms || 0), n:Math.max(0, +v.n || 0) }; return o; };
const cleanLink = l => l && typeof l === 'object' ? { g:!!l.g, k:text(l.k,24), kd:text(l.kd,10), x:text(l.x,300), c:text(l.c,24), p:text(l.p,24) } : null;
const cleanEntry = e => ({ id:text(e.id,40), ep:+e.ep || 0, seg:cleanSegs(e.seg), f:!!e.f, ...cleanLink(e), u:+e.u || 1 });
const freshProgress = () => ({ epoch:Date.now(), base:{ ms:0, n:0, days:{}, u:0 }, cycle:0, celebrated:0, half:false, finale:false, doneAt:0, read:[], visited:[], focusMs:0, sessions:0, days:{} });
const freshTimer = (mode, st) => ({ id:uid(), mode:mode || 'focus', durationMs:(st || DEFAULTS)[MODE[mode || 'focus']]*MIN, running:false, startedAt:0, elapsedBefore:0, segs:[], at:Date.now() });
const freshState = () => ({ v:4, settings:{ ...DEFAULTS }, settingsAt:0, progress:freshProgress(), timer:freshTimer(), tasks:[], activeTaskId:null, tasksAt:0, log:{}, out:{}, link:null, linkAt:0, last:0, breaks:[], post:null });

function recount(st){
  const P = st.progress, days = cleanDays(P.base.days); let ms = P.base.ms, n = P.base.n;
  const add = (k, m, c) => { const d = days[k] || (days[k] = { ms:0, n:0 }); d.ms += m; d.n += c; };
  for(const e of Object.values(st.log)){
    if(e.ep !== P.epoch) continue;
    ms += segMs(e.seg); n++;
    for(let i = 0; i+1 < e.seg.length; i += 2){ let a = e.seg[i]; const b = e.seg[i+1]; while(a < b){ const m = new Date(a); m.setHours(24,0,0,0); const z = Math.min(b, +m); add(dayKey(a), z - a, 0); a = z; } }
    if(e.seg.length) add(dayKey(e.seg[e.seg.length-1] - 1), 0, 1);
  }
  P.focusMs = ms; P.sessions = n; P.days = days; return st;
}
function sanitize(o){
  const s = freshState(); if(!o || typeof o !== 'object') return s;
  for(const k in DEFAULTS) if(o.settings && k in o.settings) s.settings[k] = typeof DEFAULTS[k] === 'boolean' ? !!o.settings[k] : clamp(Math.round(isFinite(+o.settings[k]) ? +o.settings[k] : DEFAULTS[k]), ...LIMITS[k]);
  s.settingsAt = +o.settingsAt || 0;
  if(o.progress){
    const p = o.progress, q = s.progress, b = p.base || {};
    q.epoch = p.epoch === 0 ? 0 : +p.epoch || q.epoch; q.cycle = Math.max(0, +p.cycle || 0); q.celebrated = clamp(+p.celebrated || 0, 0, GOAL); q.half = !!p.half; q.finale = !!p.finale; q.doneAt = Math.max(0, +p.doneAt || 0);
    q.base = { ms:Math.max(0, +b.ms || 0), n:Math.max(0, +b.n || 0), days:cleanDays(b.days), u:+b.u || 0 };
    q.read = Array.from(new Set((p.read || []).map(Number))).filter(n => n >= 1 && n <= GOAL); q.visited = Array.from(new Set((p.visited || []).map(v => text(v, 4))));
  }
  const t = o.timer;
  if(t && MODE[t.mode]){ s.timer = { id:text(t.id, 40) || uid(), mode:t.mode, durationMs:clamp(+t.durationMs || 0, MIN, 180*MIN), running:!!t.running && +t.startedAt > 0, startedAt:+t.startedAt || 0, elapsedBefore:Math.max(0, +t.elapsedBefore || 0), segs:cleanSegs(t.segs), at:+t.at || 0 }; }
  else s.timer = freshTimer('focus', s.settings);
  if(Array.isArray(o.tasks)) s.tasks = o.tasks.filter(t => t && t.title).slice(0, 200).map(t => ({ id:text(t.id, 40) || uid(), title:text(t.title, 200), est:clamp(+t.est || 1, 1, 50), act:clamp(+t.act || 0, 0, 999), done:!!t.done }));
  s.activeTaskId = o.activeTaskId == null ? null : String(o.activeTaskId); s.tasksAt = +o.tasksAt || 0;
  for(const e of Object.values(o.log || {})) if(e && e.id) s.log[e.id] = cleanEntry(e);
  for(const k in o.out || {}) if(s.log[k]) s.out[k] = 1;
  s.link = cleanLink(o.link); s.linkAt = +o.linkAt || 0; s.last = +o.last || 0; s.post = o.post ? String(o.post) : null;
  s.breaks = (Array.isArray(o.breaks) ? o.breaks : []).slice(-200).map(b => ({ t:+b.t || 0, m:+b.m || 0, k:b.k === 'long' ? 'long' : 'short' }));
  return recount(s);
}
/* Puts two versions together: another tab or another device. No focus can get lost or count twice. */
function merge(mine, other){
  if(!other) return mine;
  const cp = v => JSON.parse(JSON.stringify(v)), o = cp(mine), a = o.progress, b = other.progress;
  for(const e of Object.values(other.log)){ const m = o.log[e.id]; if(!m || e.u > m.u || (e.u === m.u && segMs(e.seg) > segMs(m.seg))) o.log[e.id] = cp(e); }
  for(const k in other.out || {}) o.out[k] = 1;
  if(b.epoch > a.epoch){ o.progress = cp(b); o.timer = cp(other.timer); }
  else if(b.epoch === a.epoch){
    if((b.base.u || 0) > (a.base.u || 0) || ((b.base.u || 0) === (a.base.u || 0) && b.base.ms > a.base.ms)) a.base = cp(b.base);
    a.cycle = Math.max(a.cycle, b.cycle); a.celebrated = Math.max(a.celebrated, b.celebrated); a.half = a.half || b.half; a.finale = a.finale || b.finale;
    a.doneAt = a.doneAt && b.doneAt ? Math.min(a.doneAt, b.doneAt) : a.doneAt || b.doneAt;
    a.read = Array.from(new Set(a.read.concat(b.read))).sort((x, y) => x - y); a.visited = Array.from(new Set(a.visited.concat(b.visited))).sort();
    if((other.timer.at || 0) > (o.timer.at || 0)) o.timer = cp(other.timer);
  }
  if((other.settingsAt || 0) > (o.settingsAt || 0)){ o.settings = { ...other.settings }; o.settingsAt = other.settingsAt; }
  if((other.tasksAt || 0) > (o.tasksAt || 0)){ o.tasks = cp(other.tasks); o.activeTaskId = other.activeTaskId; o.tasksAt = other.tasksAt; }
  if((other.linkAt || 0) > (o.linkAt || 0)){ o.link = cp(other.link); o.linkAt = other.linkAt; }
  if((other.breaks || []).length > o.breaks.length) o.breaks = cp(other.breaks);
  o.last = Math.max(o.last || 0, other.last || 0);
  return recount(o);
}
const parse = raw => { const o = raw ? jsonOf(raw) : null; return o ? sanitize(o) : null; };

/* Hours from the versions before accounts. Each old patrol becomes a record, and what has no record goes into the base. */
function migrate(){
  const d = jsonOf(ls(OLD)); if(!d) return null;
  const s = freshState(), P = s.progress; let sum = 0;
  Object.keys(DEFAULTS).forEach(k => { if(d.settings && k in d.settings) s.settings[k] = d.settings[k]; });
  (d.sessions || []).forEach((q, i) => {
    if(q.k !== 'patrol'){ s.breaks.push({ t:q.t, m:q.m, k:q.k === 'tour' ? 'long' : 'short' }); return; }
    const e = cleanEntry({ id:`p6_old${(+q.t).toString(36)}_${i}n`, ep:P.epoch, seg:[q.t - q.m*MIN, q.t], f:true, u:1 }); if(!e.seg.length) return;
    s.log[e.id] = e; s.out[e.id] = 1; sum += q.m;
  });
  P.base.ms = Math.max(0, (+d.totalMin || 0) - sum)*MIN;
  P.cycle = +d.cycle || 0; P.celebrated = Math.min(GOAL, Math.floor((+d.totalMin || 0)/60)); P.half = !!d.seenWin; P.finale = !!d.seen84; if(P.finale) P.doneAt = Date.now();
  P.read = d.readCases || []; P.visited = d.visited || []; s.post = d.post || null;
  s.tasks = (d.tasks || []).map(t => ({ id:String(t.id), title:t.txt, est:t.est, act:t.done_p || 0, done:!!t.done })); s.activeTaskId = d.activeTask == null ? null : String(d.activeTask);
  const t = d.timer;
  if(t && t.planMs){
    const mode = Object.keys(MODE).find(k => MODE[k] === t.mode) || 'focus', left = t.running ? t.endsAt - Date.now() : t.remainMs;
    if(t.running && t.endsAt) s.timer = { id:uid(), mode, durationMs:t.planMs, running:true, startedAt:t.endsAt - t.planMs, elapsedBefore:0, segs:[], at:Date.now() };
    else if(left > 0 && left < t.planMs) s.timer = { id:uid(), mode, durationMs:t.planMs, running:false, startedAt:0, elapsedBefore:t.planMs - left, segs:[], at:Date.now() };
    else s.timer = freshTimer(mode, s.settings);
  }
  const out = sanitize(s); out.fromOld = !d.ch2 && P.celebrated > HALF;
  if(put(KEY, JSON.stringify(out))){ put(OLD + '-backup', ls(OLD)); put(OLD, null); }
  return out;
}
let S = parse(ls(slot())) || (acct ? null : migrate()) || freshState();
const hello = !!S.fromOld; delete S.fromOld;

const say_ = (k, d) => dispatchEvent(new CustomEvent(k, { detail:d }));
function flush(){
  clearTimeout(saveT); if(wiping) return;
  const o = parse(ls(slot())); if(o) S = merge(S, o);
  if(!put(slot(), JSON.stringify(S)) && !flush.told){ flush.told = true; toast('Not saved', 'This browser does not let the site save. Your hours will be gone when you close it.'); }
  say_('p6-save');
}
function save(now){ clearTimeout(saveT); if(now) return flush(); saveT = setTimeout(flush, 120); }
/* A change is always newer than the one it replaces, also when the clock of another device runs ahead. */
const touch = k => { if(k === 'timer') S.timer.at = Math.max(Date.now(), S.timer.at + 1); else S[k + 'At'] = Math.max(Date.now(), S[k + 'At'] + 1); };

/* ---------- numbers ---------- */
const mins_ = () => Math.floor(S.progress.focusMs/MIN + 1e-6);
const hours = () => S.progress.focusMs/HOUR;
const open_ = () => Math.min(GOAL, Math.floor(hours() + 1e-6));
const rankFor = h => RANKS.reduce((r, x) => h + 1e-6 >= x.at ? x : r, RANKS[0]);
const patrols = () => Object.values(S.log).filter(e => e.ep === S.progress.epoch && e.seg.length);
const minsOn = k => S.progress.days[k] ? Math.floor(S.progress.days[k].ms/MIN + 1e-6) : 0;
const shiftsOn = k => S.progress.days[k] ? S.progress.days[k].n : 0;
const dayset = () => new Set(Object.keys(S.progress.days).filter(k => S.progress.days[k].n));
function streak(){
  const days = dayset(), p = new Date(); p.setHours(12,0,0,0);
  if(!days.has(dayKey(p))) p.setDate(p.getDate()-1);
  let n = 0; while(days.has(dayKey(p))){ n++; p.setDate(p.getDate()-1); }
  return n;
}
function bestStreak(){
  let best = 0, run = 0, prev = null;
  Array.from(dayset()).sort().forEach(k => { const d = new Date(k + 'T12:00:00'); run = prev && Math.round((d - prev)/864e5) === 1 ? run + 1 : 1; prev = d; best = Math.max(best, run); });
  return best;
}
const fmt = m => { m = Math.round(m); const h = Math.floor(m/60), r = m % 60; return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m`; };
const clockText = ms => { const t = Math.max(0, Math.ceil(ms/1000)); return pad(Math.floor(t/60)) + ':' + pad(t % 60); };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function last(n){
  const out = [], b = new Date(); b.setHours(12,0,0,0);
  for(let i = n-1; i >= 0; i--){ const d = new Date(b); d.setDate(d.getDate()-i); out.push({ d, k:dayKey(d), m:minsOn(dayKey(d)) }); }
  return out;
}

/* ---------- sound ----------
   The alarm is placed on the audio timeline when the clock starts, so it can
   ring while the tab is hidden. It is placed again whenever the tab wakes up. */
const Snd = {
  ctx:null, buf:{}, want:null, queue:[], startAt:null, held:null, release:null,
  files:{ shift:'shift-complete', brk:'break-complete', unlock:'case-unlock', rank:'rank-up', win:'city-secured', click:'ui-click' },
  init(){
    if(this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext; if(!AC) return;
    this.ctx = new AC();
    Object.entries(this.files).forEach(([k, f]) => fetch(`assets/audio/${f}.mp3`).then(r => r.arrayBuffer())
      .then(b => new Promise((ok, no) => this.ctx.decodeAudioData(b, ok, no)))
      .then(b => { this.buf[k] = b; if(this.want && this.want.key === k) this.arm(); }).catch(() => {}));
  },
  wake(){
    this.init();
    if(this.ctx && this.ctx.state !== 'running') this.ctx.resume().then(() => this.arm()).catch(() => {});
  },
  vol(){ return S.settings.muted ? 0 : S.settings.vol/100; },
  node(key, at, mul){
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = this.buf[key]; g.gain.value = this.vol()*mul; s.connect(g).connect(this.ctx.destination); s.start(at); return s;
  },
  play(key, mul){
    if(this.vol() <= 0) return;
    if(this.ctx && this.buf[key] && this.ctx.state === 'running') return this.node(key, this.ctx.currentTime, mul || 1);
    const a = new Audio(`assets/audio/${this.files[key]}.mp3`); a.volume = Math.min(1, this.vol()*(mul || 1)); a.play().catch(() => {});
  },
  schedule(key, endsAt, id){ this.want = { key, endsAt, id }; this.arm(); },
  /* Several windows can show the same timer. The one that holds the lock rings, the others stay quiet. */
  own(id, yes){
    if(this.held === id || !(navigator.locks && navigator.locks.request)) return yes();
    navigator.locks.request('precinct60-ring-' + id, { ifAvailable:true }, l => { if(!l) return; this.letGo(); this.held = id; yes(); return new Promise(r => this.release = r); }).catch(yes);
  },
  letGo(){ if(this.release) this.release(); this.release = null; this.held = null; },
  arm(){
    if(!this.want || this.ringing()) return;
    this.clear();
    const { key, endsAt } = this.want, wait = (endsAt - Date.now())/1000;
    if(wait <= 0 || !S.settings.sound || this.vol() <= 0 || !this.ctx || !this.buf[key] || this.ctx.state !== 'running') return;
    const w = this.want;
    this.own(w.id, () => {
      const s = (endsAt - Date.now())/1000; if(this.want !== w || s <= 0) return;
      this.clear(); this.startAt = this.ctx.currentTime + s;
      for(let i = 0; i < S.settings.repeat; i++) this.queue.push(this.node(key, this.startAt + i*(this.buf[key].duration + .5), 1));
    });
  },
  ringing(){ return this.startAt != null && this.ctx && this.ctx.state === 'running' && this.ctx.currentTime >= this.startAt - .3; },
  clear(){ this.queue.forEach(n => { try{ n.stop(); }catch(e){} }); this.queue = []; this.startAt = null; },
  cancel(){ this.want = null; this.clear(); this.letGo(); },
  finish(key, id){                                   // called when the time is up
    const already = this.ringing(); this.want = null; setTimeout(() => { if(this.held === id) this.letGo(); }, 8000);
    if(already){ this.queue = []; this.startAt = null; return; }   // it is ringing on its own, let it finish
    this.clear();
    if(S.settings.sound) this.own(id, () => { for(let i = 0; i < S.settings.repeat; i++) setTimeout(() => this.play(key), i*3000); });
  }
};

/* ---------- timer ---------- */
let worker = null;
try{
  worker = new Worker(URL.createObjectURL(new Blob(['let h;onmessage=e=>{clearInterval(h);if(e.data)h=setInterval(()=>postMessage(1),250)}'], { type:'text/javascript' })));
  worker.onmessage = tick;
}catch(e){}
if(navigator.locks && navigator.locks.request) navigator.locks.request('precinct60-open', { mode:'shared' }, () => new Promise(() => {})).catch(() => {});   // tells The Magic of America that a timer window is open
const isPatrol = () => S.timer.mode === 'focus';
const elapsed = (t = S.timer, now = Date.now()) => Math.min(t.durationMs, t.elapsedBefore + (t.running ? Math.max(0, now - t.startedAt) : 0));
const left = () => S.timer.durationMs - elapsed();
const endsAt = (t = S.timer) => t.startedAt + t.durationMs - t.elapsedBefore;
function drive(){                                  // sound and ticking follow the state, also when another window changed it
  const t = S.timer; if(worker) worker.postMessage(t.running);
  if(!t.running) return Snd.cancel();
  const w = Snd.want; if(!w || w.id !== t.id || Math.abs(w.endsAt - endsAt(t)) > 500) Snd.schedule(t.mode === 'focus' ? 'shift' : 'brk', endsAt(t), t.id);
}
/* The start and end times of this round so far */
function roundSegs(t = S.timer, end = Date.now()){
  const g = t.segs.slice(); if(t.running) g.push(t.startedAt, Math.max(t.startedAt, Math.min(end, endsAt(t))));
  const miss = elapsed(t, end) - segMs(g); if(miss > 1000){ const f = g.length ? g[0] : end; g.unshift(f - miss, f); }
  return g;
}
function bank(end, finished){
  const t = S.timer, seg = roundSegs(t, end), had = S.log[t.id], L = S.link || {}, own = S.tasks.find(x => x.id === S.activeTaskId && !x.done);
  if(segMs(seg) < MIN - 500 || (had && segMs(had.seg) >= segMs(seg))) return null;
  const e = cleanEntry({ g:false, k:'', kd:'', c:'', p:'', ...L, x:L.x || (own ? own.title : ''), id:t.id, ep:S.progress.epoch, seg, f:finished, u:Date.now() });
  S.log[e.id] = e; S.out[e.id] = 1; if(L.g){ S.link = { ...L, g:false }; touch('link'); }
  recount(S); return e;
}
function editRound(id, patch){ const e = S.log[id]; if(!e) return; S.log[id] = cleanEntry({ ...e, ...patch, u:Math.max(Date.now(), e.u + 1) }); S.out[id] = 1; save(true); }

function setMode(m){ const at = S.timer.at; S.timer = freshTimer(m, S.settings); S.timer.at = Math.max(Date.now(), at + 1); drive(); paintMode(); paintClock(); save(); }
function start(quiet){
  const t = S.timer; if(t.running) return;
  if(left() <= 0){ setMode(t.mode); return start(quiet); }
  const fresh = !t.elapsedBefore; t.running = true; t.startedAt = Date.now(); touch('timer');
  Snd.wake(); drive(); if(!quiet){ if(isPatrol() && fresh) newPost(); say(isPatrol() ? 'running' : 'break'); }
  paintMode(); paintClock(); save(true);
}
function pause(){
  const t = S.timer; if(!t.running) return;
  t.segs = roundSegs(t); t.elapsedBefore = elapsed(t); t.running = false; t.startedAt = 0; touch('timer');
  drive(); paintMode(); paintClock(); save(true);
}
function tick(){
  const t = S.timer; if(!t.running) return;
  if(Date.now() < endsAt(t)) return paintClock();
  const o = parse(ls(slot())); if(o){ S = merge(S, o); if(S.timer.id !== t.id || !S.timer.running) return afterStateChange(); }   // another window was first
  finish();
}
function finish(skip){
  const t = S.timer, patrol = t.mode === 'focus', when = skip ? Date.now() : endsAt(t), fresh = Date.now() - when < MIN;
  if(skip || !fresh) Snd.cancel(); else Snd.finish(patrol ? 'shift' : 'brk', t.id);
  const known = !!S.log[t.id], e = patrol ? bank(when, !skip) : null, mins = e ? Math.floor(segMs(e.seg)/MIN + .01) : Math.floor(elapsed(t, when)/MIN + .01);
  if(e && !known){
    S.progress.cycle++;
    const k = S.tasks.find(x => x.id === S.activeTaskId); if(k){ k.act++; if(k.act >= k.est){ k.done = true; S.activeTaskId = null; } touch('tasks'); }
  }
  if(!patrol && mins > 0) S.breaks = S.breaks.concat({ t:when, m:mins, k:t.mode }).slice(-200);
  const next = !patrol ? 'focus' : e && S.progress.cycle % S.settings.cycle === 0 ? 'long' : 'short';
  setMode(next); if(!fresh) S.timer.at = Math.max(when, t.at) + 1; const nid = S.timer.id;                      // a newer round on another device stays on top
  save(true); const news = checkUnlocks(); if(!news) paintAll();
  if(e){
    if(document.body.dataset.view === 'duty') cheer(); say('done'); say_('p6-round', e.id);
    if(!news && !window.P60.linked()) toast('Patrol finished', `${plural(mins, 'minute')} added. ${next === 'long' ? 'Take the long break, you have earned it.' : `Take ${S.settings.coffee} minutes off.`}`);
  }else if(!patrol){ say('idle'); if(!skip) toast('Break over', 'Ready for the next patrol?'); }
  if(!skip && fresh){
    notify(patrol, mins);
    if(next === 'focus' ? S.settings.autoWork : S.settings.autoBreak) setTimeout(() => { if(S.timer.id === nid && !S.timer.running) start(); }, 1200);
  }
}
/* New files, the two milestones and promotions. Also runs when hours arrive from another device. */
function checkUnlocks(){
  const P = S.progress, o = open_(), was = P.celebrated; if(o <= was && !(o >= GOAL && !P.finale)) return false;
  const r0 = rankFor(was).name, r1 = rankFor(o).name; P.celebrated = Math.max(was, o); paintAll(o);
  if(o >= GOAL && !P.finale){ P.finale = P.half = true; P.doneAt = P.doneAt || Date.now(); milestone(GOAL); }
  else if(o >= HALF && !P.half){ P.half = true; milestone(HALF); }
  else reveal(o);
  if(r0 !== r1) setTimeout(() => { Snd.play('rank', .7); toast('Promotion', `You are now ${r1}.`); }, 2600);
  save(true); return true;
}
/* Another tab, another device or another account: show what is true now */
function afterStateChange(){ drive(); lastText = ''; applySettings(); paintMode(); paintClock(); paintAll(); }
function notify(patrol, mins){
  if(!S.settings.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
  try{ new Notification(patrol ? 'Patrol finished' : 'Break over', { body:patrol ? `${plural(mins,'minute')} added. Time for a break.` : 'Ready for the next patrol?', icon:'assets/img/app-icon.png', tag:'precinct60' }); }catch(e){}
}

/* ---------- skyline: 84 windows, one per hour ---------- */
function rng(seed){ return () => { seed = (seed*1664525 + 1013904223) % 4294967296; return seed/4294967296; }; }
const order = (() => { const r = rng(60), a = Array.from({ length:GOAL }, (_, i) => i); for(let i = GOAL-1; i > 0; i--){ const j = Math.floor(r()*(i+1)); [a[i], a[j]] = [a[j], a[i]]; } return a; })();

function tower(x, w, top, H, kind){
  const c = x + w/2, r = (a, b, ww, h) => `M${a.toFixed(1)} ${b.toFixed(1)}h${ww.toFixed(1)}v${h.toFixed(1)}h${(-ww).toFixed(1)}z`;
  let d = r(x, top, w, H - top + 2);
  if(kind === 1) d += r(x + w*.18, top - w*.22, w*.64, w*.24) + r(x + w*.34, top - w*.44, w*.32, w*.24) + r(c - w*.025, top - w*1.02, w*.05, w*.6);
  if(kind === 2) d += `M${x + w*.1} ${top}Q${c - w*.04} ${top - w*.3} ${c} ${top - w*1.15}Q${c + w*.04} ${top - w*.3} ${x + w*.9} ${top}z`;
  if(kind === 3) d += r(x + w*.24, top - w*.05, w*.05, w*.06) + `M${x + w*.2} ${top - w*.12}v${-w*.26}l${w*.17} ${-w*.14}l${w*.17} ${w*.14}v${w*.26}z` + r(x + w*.24, top - w*.13, w*.03, w*.14) + r(x + w*.47, top - w*.13, w*.03, w*.14);
  if(kind === 4) d += `M${x} ${top + 1}L${x + w} ${top - w*.3}V${top + 2}H${x}z`;
  if(kind === 5) d += r(x + w*.14, top - w*.14, w*.5, w*.15);
  return d;
}
function buildSkyline(){
  const small = innerWidth <= 820, W = small ? 480 : 1440, H = small ? 250 : 400, n = 14, r = rng(small ? 11 : 27);
  let back = '', front = '', wins = '';
  const kinds = [5,1,4,3,2,0,5,3,4,1,0,2,5,3];
  for(let i = 0, x = -10; x < W; i++){            // far towers dip in the middle, so the clock has room
    const w = W*(.05 + r()*.035), side = Math.abs((x + w/2)/W - .5)*2, k = kinds[i % 14];
    back += tower(x, w, H*(1 - (.36 + .36*side*(.55 + r()*.45))), H, k); x += w*(.82 + r()*.3);
  }
  const bx = W*.2, by = H*.4, bw = W*.02, deck = H*.8, far = W*.42;
  const bridge = small ? '' : `<path class="sk-back" d="M${bx} ${by}h${bw}v${H-by}h${-bw}zM${far} ${by}h${bw}v${H-by}h${-bw}zM0 ${deck}H${W*.62}v7H0z"/><path class="sk-line" d="M0 ${deck}Q${bx*.6} ${deck*.92} ${bx+bw/2} ${by+4}Q${(bx+far)/2} ${deck*1.09} ${far+bw/2} ${by+4}Q${far+W*.06} ${deck*.92} ${W*.62} ${deck}"/>`;
  const ws = Array.from({ length:n }, () => .8 + r()*.45), sum = ws.reduce((a, b) => a + b, 0);
  let x = 0;
  ws.forEach((q, i) => {
    const w = q/sum*W + 1, top = H*(1 - (.24 + r()*.22)), k = kinds[(i*5 + 3) % 14], cw = w*.2, ch = Math.min(cw*1.35, (H - top)/4.9);
    front += tower(x, w, top, H, k === 1 || k === 2 ? 5 : k);
    for(let j = 0; j < 6; j++){
      const id = order[i*6 + j] + 1;
      wins += `<rect class="win" data-win="${id}" x="${(x + w*(j % 2 ? .57 : .23)).toFixed(1)}" y="${(top + ch*.6 + Math.floor(j/2)*ch*1.32).toFixed(1)}" width="${cw.toFixed(1)}" height="${ch.toFixed(1)}"/>`;
    }
    x += w - 1;
  });
  $('#skyline').innerHTML = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><path class="sk-back" d="${back}"/>${bridge}<path class="sk-front" d="${front}"/>${wins}</svg>`;
  paintWindows();
}
function paintWindows(fresh){
  const o = open_();
  $$('.win').forEach(w => {
    const id = +w.dataset.win;
    w.classList.toggle('is-lit', id <= o); w.classList.toggle('is-finest', id > HALF); w.classList.toggle('is-new', id === fresh);
    w.innerHTML = id <= o ? `<title>${id}. ${esc(fileBy(id).title)}</title>` : '';
  });
}
function silhouettes(){
  $$('.banner').forEach((b, n) => {
    const r = rng(90 + n*7), W = 1440, H = 110; let d = '';
    for(let x = -5, i = n; x < W; i++){ const w = 44 + r()*56; d += tower(x, w, H*(.42 + r()*.44), H, [5,3,4,0,1,5,2,3][i % 8]); x += w - 1; }
    b.insertAdjacentHTML('beforeend', `<div class="banner__sil" aria-hidden="true"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" style="height:clamp(46px,7.6vw,110px)"><path d="${d}"/></svg></div>`);
  });
}

/* ---------- painting ---------- */
let lastText = '';
function paintMode(){
  document.body.dataset.mode = MODE[S.timer.mode]; document.body.classList.toggle('is-running', S.timer.running);
  $$('.mtab').forEach(b => { const on = b.dataset.mode === MODE[S.timer.mode]; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', on); });
}
function paintClock(){
  const ms = left(), txt = clockText(ms), t = S.timer, fresh = !t.running && !t.elapsedBefore;
  $('#scene').style.setProperty('--p', Math.min(1, 1 - ms/t.durationMs).toFixed(4));
  $('#goLabel').textContent = t.running ? 'Pause' : !fresh ? 'Continue' : isPatrol() ? 'Start patrol' : 'Start break';
  document.title = fresh ? 'Precinct 60: Study hard, light up New York' : `${txt} ${isPatrol() ? 'Patrol' : 'Break'} | Precinct 60`;
  if(txt === lastText) return; lastText = txt;
  const c = $('#clockDigits'); c.classList.toggle('is-long', txt.length > 5);
  c.innerHTML = txt.split('').map(x => `<span${x === ':' ? ' class="c"' : ''}>${x}</span>`).join('');
}
function paintMeta(){
  $('#tabLenPatrol').textContent = S.settings.patrol; $('#tabLenCoffee').textContent = S.settings.coffee; $('#tabLenTour').textContent = S.settings.tour;
  $('#cycleNum').textContent = S.progress.cycle % S.settings.cycle + 1; $('#cycleTotal').textContent = S.settings.cycle;
}
function newPost(){ const p = PRECINCTS[Math.floor(Math.random()*PRECINCTS.length)]; S.post = p.code; paintPost(); if(mapReady) paintMap(); }
function paintPost(){ const p = PRECINCTS.find(x => x.code === S.post); $('#postLine').textContent = p ? `Your post: ${p.name}, ${p.boro}` : ''; }

const WORDS = [[84,'the best in the world'],[67,'the pride of America'],[50,'safe and proud'],[36,'standing tall'],[24,'getting stronger'],[10,'waking up'],[1,'starting to trust you'],[0,'waiting for you']];
function paintCity(){
  const o = open_(), p = Math.min(1, hours()/GOAL), next = 60 - mins_() % 60;
  $('#gauges').innerHTML = GAUGES.map(g => {
    const v = g.from + (g.to - g.from)*p, t = g.comma ? Math.round(v).toLocaleString('en-US') : v.toFixed(g.dp);
    return `<div class="g"><b>${g.prefix || ''}${t}${g.suffix ? `<small>${g.suffix}</small>` : ''}</b><span>${g.label}</span></div>`;
  }).join('');
  $('#cityWord').textContent = WORDS.find(w => o >= w[0])[1];
  $('#casesDone').textContent = o; $('#caseFill').style.width = p*100 + '%'; $('#hoursLine').textContent = fmt(mins_()) + ' on the job';
  $('#nextCaseLine').textContent = o >= GOAL ? 'Every window is lit' : `${next} min to file ${o + 1}`;
  const r = rankFor(hours()); $('#rankLabel').textContent = r.name; $('#shieldDigits').textContent = r.shield; $('#csHours').textContent = fmt(mins_());
  $('#chCases').textContent = `${Math.min(o, HALF)} of 50 open`; $('#chFinest').textContent = `${Math.max(0, o - HALF)} of 34 open`;

  const f = o < GOAL ? fileBy(o + 1) : null, l = o ? fileBy(o) : null;
  $('#upNext').innerHTML = (f ? `<div class="upnext__card ${f.id > HALF ? 'is-finest' : ''}"><span class="upnext__n" aria-hidden="true">${f.id}</span><p>Next file: ${esc(f.tag)}</p><h2>${esc(f.hook)}</h2><div class="meter"><div style="width:${(60 - next)/60*100}%"></div></div><p>${next} minutes to go</p></div>`
    : `<div class="upnext__card"><span class="upnext__n" aria-hidden="true">84</span><h2>You opened every file in the room.</h2><p>The timer is yours for as long as you want it.</p></div>`)
    + (l ? `<button class="upnext__last" data-case="${l.id}">${picture(l, '')}<span><i>Latest file</i><b>${esc(l.title)}</b></span></button>` : '');
}
function bars(n){
  const days = last(n), goal = S.settings.goal*60, max = Math.max(goal, ...days.map(d => d.m)), today = dayKey(Date.now());
  return days.map(d => `<div class="bar ${d.m ? 'has' : ''} ${d.m >= goal ? 'is-goal' : ''} ${d.k === today ? 'is-today' : ''}"><em>${d.m ? (d.m >= 60 ? +(d.m/60).toFixed(1) + 'h' : d.m + 'm') : ''}</em><i style="height:${d.m/max*78}%"></i><span>${n > 7 ? d.d.getDate() : ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.d.getDay()]}</span></div>`).join('');
}
function paintProgress(){
  const k = dayKey(Date.now()), m = minsOn(k), goal = S.settings.goal*60, wk = last(7).reduce((a, d) => a + d.m, 0), st = streak();
  $('#donutVal').textContent = fmt(m); $('#donutGoal').textContent = S.settings.goal + 'h'; $('#donutFg').style.width = Math.min(100, m/goal*100) + '%';
  $('#tShifts').textContent = shiftsOn(k); $('#tStreak').textContent = plural(st, 'day');
  $('#todayVerdict').textContent = !m ? 'Not started' : m >= goal ? 'Goal reached' : `${Math.round(m/goal*100)}% there`;
  $('#weekBars').innerHTML = bars(7); $('#weekTotal').textContent = fmt(wk);
  $('#weekNote').textContent = wk ? `About ${fmt(wk/7)} a day. White bars are days when you reached your goal.` : 'One patrol today puts the first bar on the board.';
}
function paintMemo(){
  $('#memoList').innerHTML = S.tasks.map(t => `<li class="task ${t.done ? 'is-done' : ''} ${S.activeTaskId === t.id ? 'is-active' : ''}" data-id="${esc(t.id)}">
    <button class="task__chk" data-act="done" aria-label="${t.done ? 'Mark as not finished' : 'Mark as finished'}"><svg viewBox="0 0 24 24"><path d="M4 12l6 6L20 5"/></svg></button>
    <span class="task__txt">${esc(t.title)}</span><span class="task__n">${Number(t.act) || 0} of ${plural(Number(t.est) || 1, 'patrol')}</span>
    <button class="task__go" data-act="focus">${S.activeTaskId === t.id ? 'Working on it' : 'Work on this'}</button>
    <button class="task__del" data-act="del" aria-label="Delete task"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></li>`).join('');
  $('#memoEst').textContent = `${S.tasks.reduce((a, t) => a + (Number(t.act) || 0), 0)} of ${plural(S.tasks.reduce((a, t) => a + (Number(t.est) || 0), 0), 'patrol')}`;
  $('#btnClearDone').hidden = !S.tasks.some(t => t.done);
}
function paintAll(fresh){
  paintMeta(); paintCity(); paintProgress(); paintMemo(); paintPost(); paintWindows(fresh);
  const v = document.body.dataset.view; if(v === 'cases') paintFiles(fresh); if(v === 'compstat') paintStats();
}

/* ---------- mascot + messages ---------- */
let mood = 'idle';
function say(m){ mood = m || mood; const p = BUDDY[mood], cur = $('#buddyText').textContent; let t; do{ t = p[Math.floor(Math.random()*p.length)]; }while(t === cur && p.length > 1); $('#buddyText').textContent = t; }
function cheer(){ const i = $('#buddyImg'); i.classList.remove('is-cheer'); void i.offsetWidth; i.classList.add('is-cheer'); }
function toast(title, msg, act){
  const d = document.createElement('div'); d.className = 'toast'; d.innerHTML = `<b>${esc(title)}</b>${esc(msg)}${act ? `<button type="button">${esc(act.label)}</button>` : ''}`; $('#toaster').appendChild(d);
  const bye = () => { d.classList.add('is-out'); setTimeout(() => d.remove(), 350); }; if(act) $('button', d).onclick = () => { act.fn(); bye(); };
  setTimeout(bye, act ? 11000 : 5500);
}

/* ---------- files ---------- */
let chapter = 'cases', filter = 'all', query = '';
function paintChips(){
  const list = chapter === 'cases' ? Array.from(new Set(CASE_FILES.map(c => c.era))).map(e => [e, e.replace(/\s*\(.*\)/, '')]) : FINEST_SETS.map(s => [s.key, s.name]);
  $('#eraChips').innerHTML = [['all','All']].concat(list).map(([k, n]) => `<button class="chip ${k === filter ? 'is-on' : ''}" data-era="${esc(k)}">${esc(n)}</button>`).join('');
  $$('.chapter').forEach(c => c.classList.toggle('is-on', c.dataset.chapter === chapter)); $('#caseNotice').hidden = chapter !== 'cases';
}
function card(f, fresh){
  if(f.id > open_()) return `<div class="card card--shut"><div class="card__b"><span class="big" aria-hidden="true">${f.id}</span><p class="card__h">${esc(f.hook)}</p><span class="card__m"><span>Opens at hour ${f.id}</span></span></div></div>`;
  return `<button class="card ${f.set === 'case' ? 'card--case' : ''} ${f.id === fresh ? 'is-fresh' : ''}" data-case="${f.id}">${picture(f, 'card__pic')}<span class="card__b"><span class="card__m"><span>File ${f.id}</span><span>${esc(f.year)}</span></span><h3>${esc(f.title)}</h3><span class="card__h">${esc(f.hook)}</span></span></button>`;
}
function paintFiles(fresh){
  paintChips();
  const q = query.trim().toLowerCase(), o = open_();
  const list = FILES.filter(f => (chapter === 'cases') === (f.set === 'case') && (filter === 'all' || f.era === filter) && (!q || [f.id <= o ? f.title : '', f.hook, f.tag, f.year].join(' ').toLowerCase().includes(q)));
  $('#caseGrid').innerHTML = !list.length ? '<p class="empty">No files match. Try another word or choose All.</p>'
    : chapter === 'cases' ? `<div class="grid grid--mix">${list.map(f => card(f, fresh)).join('')}</div>`
    : FINEST_SETS.map(s => { const l = list.filter(f => f.set === s.key); return l.length ? `<div class="set"><div class="set__head"><h2>${s.name}</h2><p>${s.line}</p></div><div class="grid grid--${s.key}">${l.map(f => card(f, fresh)).join('')}</div></div>` : ''; }).join('');
}
let opener = null, current = null;
function show(id, box){ if(!opener) opener = document.activeElement; $(id).hidden = false; document.body.style.overflow = 'hidden'; $(id).scrollTop = 0; if(!embed || document.hasFocus()) box.focus({ preventScroll:true }); }
function hideAll(){
  ['#caseModal','#winModal','#pageModal','#drawer','#scrim'].forEach(s => $(s).hidden = true); document.body.style.overflow = ''; current = null; stopConfetti();
  if(opener && opener.isConnected) opener.focus({ preventScroll:true }); opener = null;
}
const X = '<button class="x" data-close aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
function openFile(id){
  if(id < 1 || id > open_()) return;
  const f = fileBy(id), box = $('#caseModalBox'); current = id;
  $('#winModal').hidden = true; stopConfetti();
  if(!S.progress.read.includes(id)){ S.progress.read.push(id); save(); }
  box.innerHTML = X + picture(f, 'f__pic' + (f.set === 'case' || f.set === 'people' ? ' f__pic--fit' : ''), true) + `<div class="f__in">
    <p class="f__meta">File ${id} of ${GOAL} &middot; ${esc(f.tag)}${f.year ? ' &middot; ' + esc(f.year) : ''}</p><h2>${esc(f.title)}</h2><p class="f__hook">${esc(f.hook)}</p>
    ${f.sections.map(s => `<section><h3>${esc(s[0])}</h3><p>${esc(s[1]).replace(/\*([^*]+)\*/g, '<em>$1</em>')}</p></section>`).join('')}
    ${f.lesson ? `<div class="f__lesson"><b>For your next hour</b><p>${esc(f.lesson)}</p></div>` : ''}
    ${f.src || f.credit ? `<p class="f__src">${f.credit ? `Photo: ${esc(f.credit)}. ` : ''}${f.src ? `Read more: <a href="${esc(f.src[1])}" target="_blank" rel="noopener">${esc(f.src[0])}</a>` : ''}</p>` : ''}
    <div class="f__nav"><button class="btn btn--navy" data-nav="-1" ${id <= 1 ? 'disabled' : ''}>Previous</button><button class="btn btn--navy" data-nav="1" ${id >= open_() ? 'disabled' : ''}>Next</button></div></div>`;
  show('#caseModal', box);
}
function reveal(id){
  const f = fileBy(id), box = $('#winBox'); hideAll(); setTimeout(() => Snd.play('unlock', .8), 1600);
  box.className = 'modal__box modal__box--win modal__box--reveal';
  box.innerHTML = X + picture(f, 'f__pic', true) + `<div class="w"><p style="margin:0 0 8px">File ${id} is open</p><h2>${esc(f.title)}</h2><p>${esc(f.hook)}</p><div class="w__btns"><button class="btn btn--navy" data-case="${id}">Read it now</button><button class="btn btn--line" style="margin:0" data-close>Later</button></div></div>`;
  show('#winModal', box);
}
function milestone(n){
  const box = $('#winBox'), days = dayset().size, planner = window.P60.home; hideAll(); box.className = 'modal__box modal__box--win';
  box.innerHTML = X + (n === GOAL
    ? `<img src="${fileBy(84).img}" alt="Fireworks over Times Square"><div class="w"><h2>The best city in the world</h2><p>84 hours. 84 true stories. Every window in the skyline is lit, the streets are safe, and the department works with skill and honesty. You did this in ${plural(days, 'day')}, one hour at a time. Congratulations, Commissioner.</p><p><b>168 gems</b> are yours in <a href="${planner}#today" ${embed ? 'target="_top"' : ''}>The Magic of America</a>.</p><div class="w__btns"><button class="btn btn--navy" data-case="84">Read the last file</button><button class="btn btn--line" style="margin:0" data-close>Back to the timer</button></div></div>`
    : `<img src="${fileBy(51).img}" alt="Officers climbing a bridge at sunrise"><div class="w"><h2>All fifty cases, done</h2><p>The case room is complete. Now meet the people behind the badge: 34 new stories about special units, pioneers, famous gear and the biggest days in New York. The windows you light next will be blue.</p><div class="w__btns"><button class="btn btn--navy" data-close>Start The Finest</button><button class="btn btn--line" style="margin:0" data-case="50">Read file 50</button></div></div>`);
  show('#winModal', box); setTimeout(() => Snd.play('win'), 1500); confetti();
}
let conf = null;
function stopConfetti(){ cancelAnimationFrame(conf); conf = null; const c = $('#confetti'); c.width = c.width; }
function confetti(){
  if(S.settings.noMotion || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const c = $('#confetti'), x = c.getContext('2d'), col = ['#f9ab22','#3dc0e8','#fdeccb','#c8203a','#fff']; c.width = innerWidth; c.height = innerHeight;
  const P = Array.from({ length:170 }, () => ({ x:Math.random()*c.width, y:-Math.random()*c.height, v:2 + Math.random()*3.5, s:5 + Math.random()*9, a:Math.random()*6, c:col[Math.floor(Math.random()*5)] })), end = performance.now() + 9000;
  (function f(t){ x.clearRect(0, 0, c.width, c.height); P.forEach(p => { p.y += p.v; p.a += .06; p.x += Math.sin(p.a)*1.2; if(p.y > c.height && t < end) p.y = -20; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.s/2, -p.s/4, p.s, p.s/2); x.restore(); }); if(t < end + 5000) conf = requestAnimationFrame(f); })(performance.now());
}

/* ---------- map ---------- */
let mapReady = false, sel = null, boro = 'All', svg = null, base, V;
function buildMap(){
  if(mapReady) return;
  const [x, y, w, h] = MAP_VIEWBOX.split(' ').map(Number); base = { x, y, w, h }; V = Object.assign({}, base);
  $('#mapStage').insertAdjacentHTML('afterbegin', `<svg role="img" aria-label="Map of New York police precincts"><g>${MAP_SHAPES.map(s => `<path class="prec" data-code="${s.code}" d="${s.d}"><title>${esc((PRECINCTS.find(p => p.code === s.code) || {}).name)}</title></path>`).join('')}</g><g class="preclbls">${MAP_SHAPES.map(s => `<text class="preclbl" data-l="${s.code}" x="${s.cx}" y="${s.cy}" dy=".35em">${s.code}</text>`).join('')}</g></svg>`);
  svg = $('#mapStage svg');
  const pts = new Map(); let moved = 0, pinch = 0; const stage = $('#mapStage');
  const scale = () => { const r = svg.getBoundingClientRect(); return { r, k:Math.max(V.w/r.width, V.h/r.height) }; };
  svg.addEventListener('pointerdown', e => { pts.set(e.pointerId, { x:e.clientX, y:e.clientY }); if(pts.size === 1) moved = 0; pinch = 0; stage.classList.add('is-drag'); });
  addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if(!p) return; const { k } = scale();
    if(pts.size === 1){ const dx = e.clientX - p.x, dy = e.clientY - p.y; moved += Math.abs(dx) + Math.abs(dy); V.x -= dx*k; V.y -= dy*k; view(); }
    p.x = e.clientX; p.y = e.clientY;
    if(pts.size === 2){ const [a, b] = Array.from(pts.values()), d = Math.hypot(a.x - b.x, a.y - b.y); moved = 99; if(pinch) zoom(pinch/d, (a.x + b.x)/2, (a.y + b.y)/2); pinch = d; }
  });
  const up = e => { pts.delete(e.pointerId); pinch = 0; if(!pts.size) stage.classList.remove('is-drag'); }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
  svg.addEventListener('click', e => { const p = e.target.closest('.prec'); if(p && moved < 8) pick(p.dataset.code); });
  svg.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.15 : 1/1.15, e.clientX, e.clientY); }, { passive:false });
  function zoom(k, cx, cy){
    const { r, k:s } = scale(), fx = (cx - r.left - r.width/2)*s, fy = (cy - r.top - r.height/2)*s, w2 = Math.max(base.w*.08, Math.min(base.w*1.2, V.w*k)); k = w2/V.w;
    const mx = V.x + V.w/2 + fx, my = V.y + V.h/2 + fy; V.w *= k; V.h *= k; V.x = mx - fx*k - V.w/2; V.y = my - fy*k - V.h/2; view();
  }
  const mid = k => { const r = svg.getBoundingClientRect(); zoom(k, r.left + r.width/2, r.top + r.height/2); };
  $('#zoomIn').onclick = () => mid(1/1.5); $('#zoomOut').onclick = () => mid(1.5); $('#btnMapReset').onclick = () => { V = Object.assign({}, base); view(); };
  $('#boroSwitch').innerHTML = ['All'].concat(Array.from(new Set(PRECINCTS.map(p => p.boro)))).map(b => `<button class="chip" data-boro="${b}">${b}</button>`).join('');
  $('#boroSwitch').onclick = e => { const b = e.target.closest('[data-boro]'); if(b){ boro = b.dataset.boro; frame(MAP_SHAPES.filter(s => boro === 'All' || PRECINCTS.some(p => p.code === s.code && p.boro === boro)).map(s => s.code)); paintMap(); paintList(); } };
  mapReady = true; view(); paintMap(); paintList();
}
function frame(codes){
  if(boro === 'All'){ V = Object.assign({}, base); return view(); }
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9; codes.forEach(k => { const g = $(`.prec[data-code="${k}"]`).getBBox(); a = Math.min(a, g.x); b = Math.min(b, g.y); c = Math.max(c, g.x + g.width); d = Math.max(d, g.y + g.height); });
  const w = Math.max(c - a, (d - b)*base.w/base.h)*1.08; V = { w, h:w*base.h/base.w, x:(a + c)/2 - w/2, y:(b + d)/2 - w*base.h/base.w/2 }; view();
}
function view(){ svg.setAttribute('viewBox', `${V.x} ${V.y} ${V.w} ${V.h}`); const r = svg.getBoundingClientRect(), k = Math.max(V.w/(r.width || 1), V.h/(r.height || 1)); $('.preclbls').style.fontSize = Math.min(13, 9 + 4*(1 - V.w/base.w))*k + 'px'; }
function paintMap(){
  $$('#boroSwitch .chip').forEach(c => c.classList.toggle('is-on', c.dataset.boro === boro));
  $$('.prec').forEach(p => { const c = p.dataset.code, r = PRECINCTS.find(x => x.code === c); p.classList.toggle('is-post', c === S.post); p.classList.toggle('is-sel', c === sel); p.classList.toggle('is-dim', boro !== 'All' && r && r.boro !== boro); });
  $$('.preclbl').forEach(l => l.classList.toggle('on', l.dataset.l === S.post || l.dataset.l === sel));
}
function paintList(){
  const q = $('#precSearch').value.trim().toLowerCase(), g = {};
  PRECINCTS.forEach(p => { if((boro === 'All' || p.boro === boro) && (!q || [p.name, p.boro].concat(p.hoods).join(' ').toLowerCase().includes(q))) (g[p.boro] = g[p.boro] || []).push(p); });
  $('#precList').innerHTML = Object.entries(g).map(([b, l]) => `<div class="precgroup">${b}</div>` + l.map(p => `<button class="precrow ${p.code === sel ? 'is-on' : ''}" data-code="${p.code}"><b>${esc(p.name)}</b><i>${esc(p.hoods.slice(0, 3).join(', '))}</i></button>`).join('')).join('') || '<p class="empty">Nothing matches. Try a neighborhood, like Harlem.</p>';
}
function pick(code){
  const p = PRECINCTS.find(x => x.code === code); if(!p) return; sel = code; if(!S.progress.visited.includes(code)){ S.progress.visited.push(code); save(); }
  const s = MAP_SHAPES.find(x => x.code === code), d = $('#precDetail');
  if(s){ V.w = base.w*.3; V.h = base.h*.3; V.x = s.cx - V.w/2; V.y = s.cy - V.h/2; view(); }
  paintMap(); $$('.precrow').forEach(r => r.classList.toggle('is-on', r.dataset.code === code));
  d.hidden = false; d.innerHTML = `<button class="x" id="pdClose" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button><h2>${esc(p.name)}</h2><p class="sub">${esc(p.boro)}: ${esc(p.hoods.join(', '))}</p>${p.desc.map(t => `<p>${esc(t)}</p>`).join('')}${s ? '' : '<p class="small">This precinct is newer than our map data, so it has no shape on the map yet.</p>'}`;
  $('#pdClose').onclick = () => { d.hidden = true; sel = null; paintMap(); paintList(); };
  d.scrollIntoView({ behavior:S.settings.noMotion ? 'auto' : 'smooth', block:'nearest' });
}

/* ---------- compstat + academy ---------- */
function paintStats(){
  const h = hours(), o = open_(), wk = last(7).reduce((a, d) => a + d.m, 0), pw = last(14).slice(0, 7).reduce((a, d) => a + d.m, 0), days = dayset().size, r = rankFor(h), nx = RANKS.find(x => x.at > h), diff = wk - pw;
  $('#csKpis').innerHTML = [
    [o + ' of 84','Files open', o >= GOAL ? 'Every window is lit' : `${GOAL - o} to go`], [fmt(wk),'This week', diff === 0 ? 'Same as last week' : `${fmt(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than last week`],
    [plural(streak(),'day'),'Current streak', `Best so far: ${plural(bestStreak(),'day')}`], [days,'Days on duty', days ? `About ${fmt(mins_()/days)} each day` : 'Your first day starts with one patrol'],
    [r.name,'Rank', nx ? `${nx.name} at ${nx.at} hours` : 'You run the department'], [S.progress.read.length,'Files read', `${plural(S.progress.visited.length,'precinct')} visited`]
  ].map(k => `<div class="kpi"><span>${k[1]}</span><b>${esc(k[0])}</b><i>${esc(k[2])}</i></div>`).join('');
  $('#bars14').innerHTML = bars(14); $('#cs14').textContent = fmt(last(14).reduce((a, d) => a + d.m, 0));
  $('#rankList').innerHTML = RANKS.map(x => `<li class="${h >= x.at ? 'is-got' : ''} ${x === r ? 'is-now' : ''}"><span>${x.name}</span><span>${x.at}h</span></li>`).join('');
  const ends = patrols().map(e => new Date(e.seg[e.seg.length-1]).getHours());
  const st = { totalMin:mins_(), hours:h, cases:o, bestStreak:bestStreak(), bestDayShifts:Math.max(0, ...Array.from(dayset()).map(shiftsOn)), early:ends.some(q => q >= 4 && q < 8), late:ends.some(q => q >= 23), read:S.progress.read.length, visited:S.progress.visited.length };
  $('#medalGrid').innerHTML = MEDALS.map(m => `<div class="medal ${m.test(st) ? 'is-got' : ''}"><div class="rib" style="--a:${m.r[0]};--b:${m.r[1]};--c:${m.r[2]}"></div><b>${m.name}</b><span>${m.desc}</span></div>`).join('');
  const hist = patrols().map(e => ({ t:e.seg[e.seg.length-1], m:Math.floor(segMs(e.seg)/MIN + .01), k:'focus', x:e.x })).concat(S.breaks).sort((a, b) => b.t - a.t);
  $('#logBody').innerHTML = hist.slice(0, 30).map(s => { const d = new Date(s.t); return `<tr><td>${d.toLocaleDateString('en-US', { month:'short', day:'numeric' })}, ${d.toLocaleTimeString('en-US', { hour:'numeric', minute:'2-digit' })}</td><td>${s.k === 'focus' ? 'Patrol' + (s.x ? `: ${esc(s.x)}` : '') : s.k === 'short' ? 'Coffee run' : 'Long break'}</td><td>${Number(s.m)} min</td></tr>`; }).join('') || '<tr><td colspan="3">Nothing yet. Finish one patrol and it will show up here.</td></tr>';
  $('#logNote').textContent = hist.length > 30 ? `Showing the latest 30 of ${hist.length}.` : '';
}
function buildAcademy(){
  const col = ['--sky','--gold','--sky','--gold'];
  $('#videoGrid').innerHTML = VIDEOS.map((v, i) => `<article class="vid"><div class="vid__frame"><button class="vid__play" style="--c:var(${col[i % 4]})" data-yt="${v.id}" aria-label="Play: ${esc(v.title)}"><svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg></button></div><h3>${esc(v.title)}</h3><p>${esc(v.desc)}</p>${v.warn ? `<p class="warn">Please note: ${esc(v.warn)}</p>` : ''}</article>`).join('');
  $('#videoGrid').onclick = e => { const b = e.target.closest('[data-yt]'); if(b) b.parentElement.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${b.dataset.yt}?autoplay=1&rel=0" title="YouTube video" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`; };
  $('#faqList').innerHTML = FAQ.map(f => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('');
}

/* ---------- settings ---------- */
function bindSettings(){
  const ids = { patrol:'setPatrol', coffee:'setCoffee', tour:'setTour', cycle:'setCycle', goal:'setGoal' }, st = new Proxy({}, { get:(o, k) => S.settings[k], set:(o, k, v) => { S.settings[k] = v; touch('settings'); return true; } });
  const fill = () => { Object.entries(ids).forEach(([k, i]) => $('#' + i).value = st[k]); const cur = [st.patrol, st.coffee, st.tour, st.cycle].join(); $$('[data-preset]').forEach(b => b.classList.toggle('is-on', b.dataset.preset === cur)); };
  const apply = () => { if(!S.timer.running && !S.timer.elapsedBefore) setMode(S.timer.mode); fill(); paintMeta(); paintProgress(); save(); };
  Object.entries(ids).forEach(([k, i]) => {
    const inp = $('#' + i), commit = () => { const v = parseInt(inp.value, 10); st[k] = Math.max(+inp.min, Math.min(+inp.max, isNaN(v) ? st[k] : v)); apply(); };
    inp.addEventListener('change', commit);
    $$('[data-step]', inp.parentElement).forEach(b => b.onclick = () => { inp.value = (parseInt(inp.value, 10) || 0) + +b.dataset.step; commit(); });
  });
  $$('[data-preset]').forEach(b => b.onclick = () => { [st.patrol, st.coffee, st.tour, st.cycle] = b.dataset.preset.split(',').map(Number); apply(); });
  const toggles = { setAutoBreak:'autoBreak', setAutoWork:'autoWork', setSound:'sound', setNotify:'notify', setMotion:'noMotion' };
  Object.entries(toggles).forEach(([i, k]) => {
    const inp = $('#' + i); inp.checked = !!st[k];
    inp.onchange = () => { st[k] = inp.checked; if(k === 'noMotion') document.body.classList.toggle('no-motion', st[k]); if(k === 'sound'){ Snd.wake(); Snd.arm(); } if(k === 'notify' && inp.checked && 'Notification' in window) Notification.requestPermission().then(note); save(); };
  });
  const vol = $('#setVol'), rep = $('#setRepeat'), lab = () => { $('#volVal').textContent = st.vol + '%'; $('#repVal').textContent = st.repeat; }; vol.value = st.vol; rep.value = st.repeat; lab();
  vol.oninput = () => { st.vol = +vol.value; lab(); save(); }; vol.onchange = () => { Snd.wake(); Snd.play('click'); Snd.arm(); }; rep.oninput = () => { st.repeat = +rep.value; lab(); Snd.arm(); save(); };
  $('#btnTestSound').onclick = () => { Snd.wake(); if(st.muted || !st.vol) return toast('Sound is off', 'Tap the speaker icon or turn the volume up.'); setTimeout(() => Snd.play('shift'), 120); };
  $('#btnSound').onclick = () => { st.muted = !st.muted; document.body.classList.toggle('is-muted', st.muted); Snd.wake(); Snd.arm(); if(!st.muted) Snd.play('click'); save(); };
  $('#btnWipe').onclick = () => { if(!confirm(acct ? 'Erase every hour, file, rank and task in your account, on all your devices? You cannot undo this.' : 'Erase every hour, file, rank and task on this device? You cannot undo this.')) return; const n = freshState(); n.settings = { ...S.settings }; n.settingsAt = S.settingsAt; n.tasksAt = Math.max(Date.now(), S.tasksAt + 1); n.linkAt = Math.max(Date.now(), S.linkAt + 1); n.timer.at = Math.max(Date.now(), S.timer.at + 1); n.last = S.last; n.post = S.post; n.progress.epoch = Math.max(Date.now(), S.progress.epoch + 1); S = n; put(slot(), JSON.stringify(S)); put(OLD + '-backup', null); flush(); hideAll(); afterStateChange(); toast('A fresh start', 'Everything is back at zero.'); };
  $('#btnExport').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 2)], { type:'application/json' })); a.download = 'precinct60-progress.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  const note = () => { $('#notifyNote').textContent = !('Notification' in window) ? 'This browser cannot show notifications.' : Notification.permission === 'denied' ? 'Your browser is blocking notifications for this site. You can change that in the browser settings.' : ''; };
  applySettings = () => { fill(); lab(); vol.value = st.vol; rep.value = st.repeat; Object.entries(toggles).forEach(([i, k]) => $('#' + i).checked = !!st[k]); document.body.classList.toggle('no-motion', st.noMotion); document.body.classList.toggle('is-muted', st.muted); };
  applySettings(); note();
}
let applySettings = () => {};

/* ---------- moving around ---------- */
const VIEWS = ['duty','cases','map','academy','compstat'];
function go(v){
  document.body.dataset.view = v; $$('.view').forEach(x => x.classList.toggle('is-on', x.id === 'view-' + v)); $$('.nav__btn').forEach(b => { b.classList.toggle('is-on', b.dataset.go === v); });
  if(v === 'cases') paintFiles(); if(v === 'map'){ buildMap(); view(); } if(v === 'compstat') paintStats();
  scrollTo(0, 0); history.replaceState(null, '', '#' + v);
}
function wire(){
  document.addEventListener('click', e => {
    const t = s => e.target.closest(s); let b;
    if((b = t('[data-go]'))){ e.preventDefault(); return go(b.dataset.go); }
    if(t('[data-close]') || e.target.matches('.modal,.scrim')) return hideAll();
    if((b = t('[data-nav]'))) return openFile(current + +b.dataset.nav);
    if((b = t('[data-case]'))) return openFile(+b.dataset.case);
    if((b = t('.win.is-lit'))) return openFile(+b.dataset.win);
  });
  $$('.mtab').forEach(b => b.onclick = () => { const m = Object.keys(MODE).find(k => MODE[k] === b.dataset.mode); if(m === S.timer.mode) return; if(elapsed() > 0 && !confirm('Change now? The time on this round will not be counted.')) return; setMode(m); say(isPatrol() ? 'idle' : 'break'); });
  $('#btnGo').onclick = () => S.timer.running ? pause() : start();
  $('#btnReset').onclick = () => { if(elapsed() > 0 && !confirm('Start this round again from the beginning?')) return; setMode(S.timer.mode); };
  $('#btnSkip').onclick = () => { const spent = elapsed(); if(isPatrol() && spent > MIN && !confirm(`Finish early? Your ${plural(Math.floor(spent/MIN), 'minute')} will be counted.`)) return; finish(true); };
  $('#btnSettings').onclick = () => { opener = document.activeElement; $('#drawer').hidden = $('#scrim').hidden = false; document.body.style.overflow = 'hidden'; $('#btnCloseDrawer').focus(); }; $('#btnCloseDrawer').onclick = hideAll;
  $('#buddyMore').onclick = () => { say(); cheer(); };
  $('#memoForm').onsubmit = e => { e.preventDefault(); const i = $('#memoInput'), txt = i.value.trim(); if(!txt) return i.focus(); const id = uid(); S.tasks.push({ id, title:txt, est:Math.max(1, Math.min(20, parseInt($('#memoEstIn').value, 10) || 1)), act:0, done:false }); if(S.activeTaskId == null) S.activeTaskId = id; touch('tasks'); i.value = ''; $('#memoEstIn').value = 1; paintMemo(); save(); };
  $('#memoList').onclick = e => { const b = e.target.closest('[data-act]'); if(!b) return; const id = b.closest('.task').dataset.id, t = S.tasks.find(x => x.id === id), a = b.dataset.act; if(!t) return; if(a === 'done'){ t.done = !t.done; if(t.done && S.activeTaskId === id) S.activeTaskId = null; } if(a === 'del'){ S.tasks = S.tasks.filter(x => x !== t); if(S.activeTaskId === id) S.activeTaskId = null; } if(a === 'focus'){ S.activeTaskId = S.activeTaskId === id ? null : id; t.done = false; } touch('tasks'); paintMemo(); save(); };
  $('#btnClearDone').onclick = () => { S.tasks = S.tasks.filter(t => !t.done); touch('tasks'); paintMemo(); save(); };
  $('#caseSearch').oninput = e => { query = e.target.value; paintFiles(); };
  $('#eraChips').onclick = e => { const c = e.target.closest('[data-era]'); if(c){ filter = c.dataset.era; paintFiles(); } };
  $('#chapters').onclick = e => { const c = e.target.closest('[data-chapter]'); if(c){ chapter = c.dataset.chapter; filter = 'all'; paintFiles(); } };
  $('#precSearch').oninput = paintList; $('#precList').onclick = e => { const r = e.target.closest('[data-code]'); if(r) pick(r.dataset.code); };
  $('#acadTabs').onclick = e => { const b = e.target.closest('[data-acad]'); if(b){ $$('#acadTabs .chip').forEach(x => x.classList.toggle('is-on', x === b)); $$('.acadpane').forEach(p => p.classList.toggle('is-on', p.id === 'acad-' + b.dataset.acad)); } };
  document.addEventListener('keydown', e => {
    const modal = !$('#caseModal').hidden ? '#caseModal' : !$('#pageModal').hidden ? '#pageModal' : !$('#winModal').hidden ? '#winModal' : !$('#drawer').hidden ? '#drawer' : null;
    if(e.key === 'Escape' && modal) return hideAll();
    if(e.key === 'Tab' && modal){ const f = $$('button:not(:disabled),a[href],input', $(modal)), a = f[0], z = f[f.length-1]; if(e.shiftKey && (document.activeElement === a || !$(modal).contains(document.activeElement))){ e.preventDefault(); z.focus(); } else if(!e.shiftKey && document.activeElement === z){ e.preventDefault(); a.focus(); } return; }
    if(current && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) return openFile(current + (e.key === 'ArrowRight' ? 1 : -1));
    if(e.code === 'Space' && !modal && document.body.dataset.view === 'duty' && !/^(INPUT|BUTTON|A|TEXTAREA|SUMMARY)$/.test(document.activeElement.tagName)){ e.preventDefault(); S.timer.running ? pause() : start(); }
  });
  const wake = () => { if(document.hidden) return; tick(); if(S.timer.running){ Snd.wake(); Snd.arm(); } else paintProgress(); };
  document.addEventListener('visibilitychange', () => document.hidden ? flush() : wake()); addEventListener('focus', wake); addEventListener('pageshow', wake);
  addEventListener('pagehide', flush);
  addEventListener('storage', e => { if(e.key === slot() && e.newValue){ const o = parse(e.newValue); if(o){ S = merge(S, o); afterStateChange(); } } });
  document.addEventListener('pointerdown', () => { if(S.timer.running) Snd.wake(); });
  let small = innerWidth <= 820; addEventListener('resize', () => { if(small !== (innerWidth <= 820)){ small = !small; buildSkyline(); } if(mapReady) view(); });
}

wire(); bindSettings(); buildAcademy(); buildSkyline(); silhouettes();
if(!PRECINCTS.some(p => p.code === S.post)) S.post = PRECINCTS[Math.floor(Math.random()*PRECINCTS.length)].code;
paintMode(); paintClock(); paintAll(); say('idle');
const h0 = location.hash.slice(1); if(VIEWS.includes(h0) && h0 !== 'duty') go(h0);
if(open_() >= HALF) chapter = 'finest';

/* for cloud.js and link.js */
window.P60 = {
  get S(){ return S; }, set S(v){ S = v; }, get acct(){ return acct; },
  $, $$, esc, pad, fmt, dayKey, segMs, KEY, ACCT, MIN, embed, slot, put, ls, jsonOf, sanitize, merge, parse, freshState, recount, cleanLink, elapsed, plural,
  save, flush, touch, editRound, setMode, start, pause, checkUnlocks, afterStateChange, paintAll, toast, go, show, hideAll, X,
  linked:() => false, wake:() => Snd.wake(),
  ask:async (t, x, yes, no) => confirm([t, x, yes ? `OK: ${yes}. Cancel: ${no || 'go back'}.` : ''].filter(Boolean).join('\n\n')),
  /* Open the copy of an account, or the one of this browser when u is null */
  openSlot(u, quiet){
    if(!quiet) flush(); clearTimeout(saveT); acct = u; put(ACCT, u ? JSON.stringify(u) : null);
    const raw = ls(slot()), n = parse(raw) || freshState(); if(u && !raw){ n.progress.epoch = 0; n.settings = { ...S.settings }; n.timer.at = 0; } n.post = n.post || S.post; S = n;
  },
  boot(){
    const t = S.timer;
    if(t.running && t.mode !== 'focus' && Date.now() - endsAt(t) > 12*HOUR) setMode('focus');
    else if(t.running && Date.now() - endsAt(t) > 12*HOUR) setMode('focus');                     // too long ago to be real
    else if(t.running){ drive(); tick(); }
    checkUnlocks(); if(hello) setTimeout(() => toast('Welcome back', `Your extra hours just opened ${plural(open_() - HALF, 'new file')} in The Finest.`), 1200);
    save();
  }
};
setInterval(tick, 1000);
})();
