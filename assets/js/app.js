/* PRECINCT 60
   The timer never counts down a variable. It stores the exact finish time and
   asks the device clock how much is left, so slow background tabs cannot drift. */
(function () {
'use strict';

const $  = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const KEY = 'precinct60.v3';          // same key as version one, so progress carries over
const GOAL = 84, HALF = 50;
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

/* ---------- state ---------- */
const DEFAULTS = { patrol:60, coffee:10, tour:40, cycle:4, autoBreak:false, autoWork:false, sound:true, vol:80, repeat:2, notify:false, goal:2, noMotion:false, muted:false };
let S = { v:3, settings:Object.assign({}, DEFAULTS), totalMin:0, sessions:[], tasks:[], activeTask:null, cycle:0, readCases:[], visited:[], seenWin:false, seen84:false, ch2:false, post:null, timer:null };
let wiping = false, saveT = null;

function load(){
  try{
    const d = JSON.parse(localStorage.getItem(KEY) || 'null');
    if(!d) return;
    S = Object.assign(S, d);
    S.settings = Object.assign({}, DEFAULTS, d.settings || {});
  }catch(e){ console.warn('Could not read saved progress', e); }
}
function persist(){
  if(wiping) return;
  S.timer = { mode:T.mode, running:T.running, endsAt:T.endsAt, remainMs:T.remainMs, planMs:T.planMs };
  try{ localStorage.setItem(KEY, JSON.stringify(S)); }catch(e){ console.warn('Could not save progress', e); }
}
function save(){ clearTimeout(saveT); saveT = setTimeout(persist, 200); }

/* ---------- numbers ---------- */
const hours = () => S.totalMin / 60;
const open_ = () => Math.min(GOAL, Math.floor(S.totalMin / 60));
const rankFor = h => RANKS.reduce((r, x) => h + 1e-9 >= x.at ? x : r, RANKS[0]);
const dayKey = t => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate()); };
const patrols = () => S.sessions.filter(s => s.k === 'patrol');
const minsOn = k => patrols().reduce((a, s) => a + (dayKey(s.t) === k ? s.m : 0), 0);
const shiftsOn = k => patrols().filter(s => dayKey(s.t) === k).length;
const dayset = () => new Set(patrols().map(s => dayKey(s.t)));
function streak(){
  const days = dayset(), p = new Date(); p.setHours(12,0,0,0);
  if(!days.has(dayKey(p))) p.setDate(p.getDate()-1);
  let n = 0; while(days.has(dayKey(p))){ n++; p.setDate(p.getDate()-1); }
  return n;
}
function bestStreak(){
  let best = 0, run = 0, prev = null;
  Array.from(dayset()).sort().forEach(k => {
    const d = new Date(k + 'T12:00:00');
    run = prev && Math.round((d - prev)/864e5) === 1 ? run + 1 : 1;
    prev = d; best = Math.max(best, run);
  });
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
  ctx:null, buf:{}, want:null, queue:[], startAt:null,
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
  schedule(key, endsAt){ this.want = { key, endsAt }; this.arm(); },
  arm(){
    if(!this.want || this.ringing()) return;
    this.clear();
    const { key, endsAt } = this.want, wait = (endsAt - Date.now())/1000;
    if(wait <= 0 || !S.settings.sound || this.vol() <= 0 || !this.ctx || !this.buf[key] || this.ctx.state !== 'running') return;
    this.startAt = this.ctx.currentTime + wait;
    for(let i = 0; i < S.settings.repeat; i++) this.queue.push(this.node(key, this.startAt + i*(this.buf[key].duration + .5), 1));
  },
  ringing(){ return this.startAt != null && this.ctx && this.ctx.state === 'running' && this.ctx.currentTime >= this.startAt - .3; },
  clear(){ this.queue.forEach(n => { try{ n.stop(); }catch(e){} }); this.queue = []; this.startAt = null; },
  cancel(){ this.want = null; this.clear(); },
  finish(key){                                   // called when the time is up
    const already = this.ringing(); this.want = null;
    if(already){ this.queue = []; this.startAt = null; return; }   // it is ringing on its own, let it finish
    this.clear();
    if(S.settings.sound) for(let i = 0; i < S.settings.repeat; i++) setTimeout(() => this.play(key), i*3000);
  }
};

/* ---------- timer ---------- */
const T = { mode:'patrol', running:false, endsAt:null, remainMs:0, planMs:0 };
let worker = null;
try{
  worker = new Worker(URL.createObjectURL(new Blob(['let h;onmessage=e=>{clearInterval(h);if(e.data)h=setInterval(()=>postMessage(1),250)}'], { type:'text/javascript' })));
  worker.onmessage = tick;
}catch(e){}
const drive = on => worker && worker.postMessage(on);
const left = () => T.running ? Math.max(0, T.endsAt - Date.now()) : T.remainMs;

function setMode(m){
  T.mode = m; T.running = false; T.endsAt = null; T.planMs = T.remainMs = S.settings[m]*60000;
  drive(false); paintMode(); paintClock(); save();
}
function start(quiet){
  if(T.remainMs <= 0) T.remainMs = T.planMs;
  T.endsAt = Date.now() + T.remainMs; T.running = true;
  Snd.wake(); Snd.schedule(T.mode === 'patrol' ? 'shift' : 'brk', T.endsAt); drive(true);
  if(!quiet){ if(T.mode === 'patrol' && T.remainMs === T.planMs) newPost(); say(T.mode === 'patrol' ? 'running' : 'break'); }
  paintMode(); paintClock(); save();
}
function pause(){
  if(!T.running) return;
  T.remainMs = left(); T.running = false; T.endsAt = null;
  drive(false); Snd.cancel(); paintMode(); paintClock(); save();
}
function reset(){ Snd.cancel(); setMode(T.mode); }
function tick(){ if(!T.running) return; if(Date.now() >= T.endsAt) finish(); else paintClock(); }

function finish(o){
  o = o || {};
  const mode = T.mode, when = o.skip ? Date.now() : (T.endsAt || Date.now());
  const mins = Math.floor((o.skip ? o.spent : T.planMs)/60000 + .01);
  if(o.skip) Snd.cancel(); else if(o.away) Snd.cancel(); else Snd.finish(mode === 'patrol' ? 'shift' : 'brk');

  const before = open_(), rank0 = rankFor(hours()).name;
  if(mins > 0){
    S.sessions.push({ t:when, m:mins, k:mode });
    if(S.sessions.length > 2000) S.sessions = S.sessions.slice(-2000);
    if(mode === 'patrol'){
      S.totalMin += mins; S.cycle++;
      const t = S.tasks.find(x => x.id === S.activeTask);
      if(t){ t.done_p = (t.done_p || 0) + 1; if(t.done_p >= t.est){ t.done = true; S.activeTask = null; } }
    }
  }
  const next = mode !== 'patrol' ? 'patrol' : (mins > 0 && S.cycle % S.settings.cycle === 0 ? 'tour' : 'coffee');
  setMode(next);
  const now = open_(), rank1 = rankFor(hours()).name;
  paintAll(now > before ? now : null);

  if(mode === 'patrol' && mins > 0){
    cheer(); say('done');
    if(now >= GOAL && !S.seen84){ S.seen84 = S.seenWin = true; milestone(GOAL); }
    else if(now >= HALF && before < HALF && !S.seenWin){ S.seenWin = true; milestone(HALF); }
    else if(now > before) reveal(now);
    else toast('Patrol finished', `${plural(mins, 'minute')} added. ${next === 'tour' ? 'Take the long break, you have earned it.' : `Take ${S.settings.coffee} minutes off.`}`);
    if(rank1 !== rank0) setTimeout(() => { Snd.play('rank', .7); toast('Promotion', `You are now ${rank1}.`); }, 2600);
  }else if(mode !== 'patrol'){ say('idle'); if(!o.skip) toast('Break over', 'Ready for the next patrol?'); }

  if(!o.skip && !o.away) notify(mode, mins);
  persist();
  if((next === 'patrol' ? S.settings.autoWork : S.settings.autoBreak) && !o.away) setTimeout(() => { if(!T.running && T.mode === next && T.remainMs === T.planMs) start(); }, 1200);
}

function restore(){
  const t = S.timer;
  if(!t || !DEFAULTS[t.mode] || !t.planMs) return setMode('patrol');
  T.mode = t.mode; T.planMs = t.planMs;
  if(t.running && t.endsAt){
    const r = t.endsAt - Date.now();
    if(r > 0){ T.remainMs = r; return start(true); }
    if(r > -12*36e5){ T.endsAt = t.endsAt; return finish({ away:true }); }
    return setMode(t.mode);
  }
  if(t.remainMs > 0 && t.remainMs < t.planMs){ T.remainMs = t.remainMs; paintMode(); paintClock(); }
  else setMode(t.mode);
}
function notify(mode, mins){
  if(!S.settings.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
  try{ new Notification(mode === 'patrol' ? 'Patrol finished' : 'Break over', { body:mode === 'patrol' ? `${plural(mins,'minute')} added. Time for a break.` : 'Ready for the next patrol?', icon:'assets/img/app-icon.png', tag:'precinct60' }); }catch(e){}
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
  document.body.dataset.mode = T.mode; document.body.classList.toggle('is-running', T.running);
  $$('.mtab').forEach(b => { const on = b.dataset.mode === T.mode; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', on); });
}
function paintClock(){
  const ms = left(), txt = clockText(ms), fresh = !T.running && T.remainMs >= T.planMs;
  $('#scene').style.setProperty('--p', T.planMs ? Math.min(1, 1 - ms/T.planMs).toFixed(4) : 0);
  $('#goLabel').textContent = T.running ? 'Pause' : !fresh ? 'Continue' : T.mode === 'patrol' ? 'Start patrol' : 'Start break';
  document.title = fresh ? 'Precinct 60: Study hard, light up New York' : `${txt} ${T.mode === 'patrol' ? 'Patrol' : 'Break'} | Precinct 60`;
  if(txt === lastText) return; lastText = txt;
  const c = $('#clockDigits'); c.classList.toggle('is-long', txt.length > 5);
  c.innerHTML = txt.split('').map(x => `<span${x === ':' ? ' class="c"' : ''}>${x}</span>`).join('');
}
function paintMeta(){
  $('#tabLenPatrol').textContent = S.settings.patrol; $('#tabLenCoffee').textContent = S.settings.coffee; $('#tabLenTour').textContent = S.settings.tour;
  $('#cycleNum').textContent = S.cycle % S.settings.cycle + 1; $('#cycleTotal').textContent = S.settings.cycle;
}
function newPost(){ const p = PRECINCTS[Math.floor(Math.random()*PRECINCTS.length)]; S.post = p.code; paintPost(); if(mapReady) paintMap(); }
function paintPost(){ const p = PRECINCTS.find(x => x.code === S.post); $('#postLine').textContent = p ? `Your post: ${p.name}, ${p.boro}` : ''; }

const WORDS = [[84,'the best in the world'],[67,'the pride of America'],[50,'safe and proud'],[36,'standing tall'],[24,'getting stronger'],[10,'waking up'],[1,'starting to trust you'],[0,'waiting for you']];
function paintCity(){
  const o = open_(), p = Math.min(1, hours()/GOAL), next = 60 - S.totalMin % 60;
  $('#gauges').innerHTML = GAUGES.map(g => {
    const v = g.from + (g.to - g.from)*p, t = g.comma ? Math.round(v).toLocaleString('en-US') : v.toFixed(g.dp);
    return `<div class="g"><b>${g.prefix || ''}${t}${g.suffix ? `<small>${g.suffix}</small>` : ''}</b><span>${g.label}</span></div>`;
  }).join('');
  $('#cityWord').textContent = WORDS.find(w => o >= w[0])[1];
  $('#casesDone').textContent = o; $('#caseFill').style.width = p*100 + '%'; $('#hoursLine').textContent = fmt(S.totalMin) + ' on the job';
  $('#nextCaseLine').textContent = o >= GOAL ? 'Every window is lit' : `${next} min to file ${o + 1}`;
  const r = rankFor(hours()); $('#rankLabel').textContent = r.name; $('#shieldDigits').textContent = r.shield; $('#csHours').textContent = fmt(S.totalMin);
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
  $('#memoList').innerHTML = S.tasks.map(t => `<li class="task ${t.done ? 'is-done' : ''} ${S.activeTask === t.id ? 'is-active' : ''}" data-id="${Number(t.id)}">
    <button class="task__chk" data-act="done" aria-label="${t.done ? 'Mark as not finished' : 'Mark as finished'}"><svg viewBox="0 0 24 24"><path d="M4 12l6 6L20 5"/></svg></button>
    <span class="task__txt">${esc(t.txt)}</span><span class="task__n">${Number(t.done_p) || 0} of ${plural(Number(t.est) || 1, 'patrol')}</span>
    <button class="task__go" data-act="focus">${S.activeTask === t.id ? 'Working on it' : 'Work on this'}</button>
    <button class="task__del" data-act="del" aria-label="Delete task"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></li>`).join('');
  $('#memoEst').textContent = `${S.tasks.reduce((a, t) => a + (Number(t.done_p) || 0), 0)} of ${plural(S.tasks.reduce((a, t) => a + (Number(t.est) || 0), 0), 'patrol')}`;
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
function toast(title, msg){
  const d = document.createElement('div'); d.className = 'toast'; d.innerHTML = `<b>${esc(title)}</b>${esc(msg)}`; $('#toaster').appendChild(d);
  setTimeout(() => { d.classList.add('is-out'); setTimeout(() => d.remove(), 350); }, 5500);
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
function show(id, box){ if(!opener) opener = document.activeElement; $(id).hidden = false; document.body.style.overflow = 'hidden'; $(id).scrollTop = 0; box.focus({ preventScroll:true }); }
function hideAll(){
  ['#caseModal','#winModal','#drawer','#scrim'].forEach(s => $(s).hidden = true); document.body.style.overflow = ''; current = null; stopConfetti();
  if(opener && opener.isConnected) opener.focus({ preventScroll:true }); opener = null;
}
const X = '<button class="x" data-close aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
function openFile(id){
  if(id < 1 || id > open_()) return;
  const f = fileBy(id), box = $('#caseModalBox'); current = id;
  $('#winModal').hidden = true; stopConfetti();
  if(!S.readCases.includes(id)){ S.readCases.push(id); save(); }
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
  const box = $('#winBox'), days = dayset().size; hideAll(); box.className = 'modal__box modal__box--win';
  box.innerHTML = X + (n === GOAL
    ? `<img src="${fileBy(84).img}" alt="Fireworks over Times Square"><div class="w"><h2>The best city in the world</h2><p>84 hours. 84 true stories. Every window in the skyline is lit, the streets are safe, and the department works with skill and honesty. You did this in ${plural(days, 'day')}, one hour at a time. Congratulations, Commissioner.</p><div class="w__btns"><button class="btn btn--navy" data-case="84">Read the last file</button><button class="btn btn--line" style="margin:0" data-close>Back to the timer</button></div></div>`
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
  const p = PRECINCTS.find(x => x.code === code); if(!p) return; sel = code; if(!S.visited.includes(code)){ S.visited.push(code); save(); }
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
    [plural(streak(),'day'),'Current streak', `Best so far: ${plural(bestStreak(),'day')}`], [days,'Days on duty', days ? `About ${fmt(S.totalMin/days)} each day` : 'Your first day starts with one patrol'],
    [r.name,'Rank', nx ? `${nx.name} at ${nx.at} hours` : 'You run the department'], [S.readCases.length,'Files read', `${plural(S.visited.length,'precinct')} visited`]
  ].map(k => `<div class="kpi"><span>${k[1]}</span><b>${esc(k[0])}</b><i>${esc(k[2])}</i></div>`).join('');
  $('#bars14').innerHTML = bars(14); $('#cs14').textContent = fmt(last(14).reduce((a, d) => a + d.m, 0));
  $('#rankList').innerHTML = RANKS.map(x => `<li class="${h >= x.at ? 'is-got' : ''} ${x === r ? 'is-now' : ''}"><span>${x.name}</span><span>${x.at}h</span></li>`).join('');
  const st = { totalMin:S.totalMin, hours:h, cases:o, bestStreak:bestStreak(), bestDayShifts:Math.max(0, ...Array.from(dayset()).map(shiftsOn)), early:patrols().some(s => { const q = new Date(s.t).getHours(); return q >= 4 && q < 8; }), late:patrols().some(s => new Date(s.t).getHours() >= 23), read:S.readCases.length, visited:S.visited.length };
  $('#medalGrid').innerHTML = MEDALS.map(m => `<div class="medal ${m.test(st) ? 'is-got' : ''}"><div class="rib" style="--a:${m.r[0]};--b:${m.r[1]};--c:${m.r[2]}"></div><b>${m.name}</b><span>${m.desc}</span></div>`).join('');
  $('#logBody').innerHTML = S.sessions.slice().sort((a, b) => b.t - a.t).slice(0, 30).map(s => { const d = new Date(s.t); return `<tr><td>${d.toLocaleDateString('en-US', { month:'short', day:'numeric' })}, ${d.toLocaleTimeString('en-US', { hour:'numeric', minute:'2-digit' })}</td><td>${s.k === 'patrol' ? 'Patrol' : s.k === 'coffee' ? 'Coffee run' : 'Long break'}</td><td>${Number(s.m)} min</td></tr>`; }).join('') || '<tr><td colspan="3">Nothing yet. Finish one patrol and it will show up here.</td></tr>';
  $('#logNote').textContent = S.sessions.length > 30 ? `Showing the latest 30 of ${S.sessions.length}.` : '';
}
function buildAcademy(){
  const col = ['--sky','--gold','--sky','--gold'];
  $('#videoGrid').innerHTML = VIDEOS.map((v, i) => `<article class="vid"><div class="vid__frame"><button class="vid__play" style="--c:var(${col[i % 4]})" data-yt="${v.id}" aria-label="Play: ${esc(v.title)}"><svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg></button></div><h3>${esc(v.title)}</h3><p>${esc(v.desc)}</p>${v.warn ? `<p class="warn">Please note: ${esc(v.warn)}</p>` : ''}</article>`).join('');
  $('#videoGrid').onclick = e => { const b = e.target.closest('[data-yt]'); if(b) b.parentElement.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${b.dataset.yt}?autoplay=1&rel=0" title="YouTube video" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`; };
  $('#faqList').innerHTML = FAQ.map(f => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('');
}

/* ---------- settings ---------- */
function bindSettings(){
  const ids = { patrol:'setPatrol', coffee:'setCoffee', tour:'setTour', cycle:'setCycle', goal:'setGoal' }, st = S.settings;
  const fill = () => { Object.entries(ids).forEach(([k, i]) => $('#' + i).value = st[k]); const cur = [st.patrol, st.coffee, st.tour, st.cycle].join(); $$('[data-preset]').forEach(b => b.classList.toggle('is-on', b.dataset.preset === cur)); };
  const apply = () => { if(!T.running && T.remainMs >= T.planMs) setMode(T.mode); fill(); paintMeta(); paintProgress(); save(); };
  Object.entries(ids).forEach(([k, i]) => {
    const inp = $('#' + i), commit = () => { const v = parseInt(inp.value, 10); st[k] = Math.max(+inp.min, Math.min(+inp.max, isNaN(v) ? st[k] : v)); apply(); };
    inp.addEventListener('change', commit);
    $$('[data-step]', inp.parentElement).forEach(b => b.onclick = () => { inp.value = (parseInt(inp.value, 10) || 0) + +b.dataset.step; commit(); });
  });
  $$('[data-preset]').forEach(b => b.onclick = () => { [st.patrol, st.coffee, st.tour, st.cycle] = b.dataset.preset.split(',').map(Number); apply(); });
  Object.entries({ setAutoBreak:'autoBreak', setAutoWork:'autoWork', setSound:'sound', setNotify:'notify', setMotion:'noMotion' }).forEach(([i, k]) => {
    const inp = $('#' + i); inp.checked = !!st[k];
    inp.onchange = () => { st[k] = inp.checked; if(k === 'noMotion') document.body.classList.toggle('no-motion', st[k]); if(k === 'sound'){ Snd.wake(); Snd.arm(); } if(k === 'notify' && inp.checked && 'Notification' in window) Notification.requestPermission().then(note); save(); };
  });
  document.body.classList.toggle('no-motion', st.noMotion); document.body.classList.toggle('is-muted', st.muted);
  const vol = $('#setVol'), rep = $('#setRepeat'), lab = () => { $('#volVal').textContent = st.vol + '%'; $('#repVal').textContent = st.repeat; }; vol.value = st.vol; rep.value = st.repeat; lab();
  vol.oninput = () => { st.vol = +vol.value; lab(); save(); }; vol.onchange = () => { Snd.wake(); Snd.play('click'); Snd.arm(); }; rep.oninput = () => { st.repeat = +rep.value; lab(); Snd.arm(); save(); };
  $('#btnTestSound').onclick = () => { Snd.wake(); if(st.muted || !st.vol) return toast('Sound is off', 'Tap the speaker icon or turn the volume up.'); setTimeout(() => Snd.play('shift'), 120); };
  $('#btnSound').onclick = () => { st.muted = !st.muted; document.body.classList.toggle('is-muted', st.muted); Snd.wake(); Snd.arm(); if(!st.muted) Snd.play('click'); save(); };
  $('#btnWipe').onclick = () => { if(!confirm('Erase every hour, file, rank and task on this device? You cannot undo this.')) return; wiping = true; clearTimeout(saveT); localStorage.removeItem(KEY); location.reload(); };
  $('#btnExport').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 2)], { type:'application/json' })); a.download = 'precinct60-progress.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  const note = () => { $('#notifyNote').textContent = !('Notification' in window) ? 'This browser cannot show notifications.' : Notification.permission === 'denied' ? 'Your browser is blocking notifications for this site. You can change that in the browser settings.' : ''; };
  fill(); note();
}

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
  $$('.mtab').forEach(b => b.onclick = () => { if(b.dataset.mode === T.mode) return; if((T.running || T.remainMs < T.planMs) && !confirm('Change now? The time on this round will not be counted.')) return; Snd.cancel(); setMode(b.dataset.mode); say(T.mode === 'patrol' ? 'idle' : 'break'); });
  $('#btnGo').onclick = () => T.running ? pause() : start();
  $('#btnReset').onclick = () => { if(T.remainMs < T.planMs || T.running) if(!confirm('Start this round again from the beginning?')) return; reset(); };
  $('#btnSkip').onclick = () => { const spent = T.planMs - left(); if(T.mode === 'patrol' && spent > 60000 && !confirm(`Finish early? Your ${plural(Math.floor(spent/60000), 'minute')} will be counted.`)) return; finish({ skip:true, spent }); };
  $('#btnSettings').onclick = () => { opener = document.activeElement; $('#drawer').hidden = $('#scrim').hidden = false; document.body.style.overflow = 'hidden'; $('#btnCloseDrawer').focus(); }; $('#btnCloseDrawer').onclick = hideAll;
  $('#buddyMore').onclick = () => { say(); cheer(); };
  $('#memoForm').onsubmit = e => { e.preventDefault(); const i = $('#memoInput'), txt = i.value.trim(); if(!txt) return i.focus(); const id = Date.now(); S.tasks.push({ id, txt, est:Math.max(1, Math.min(20, parseInt($('#memoEstIn').value, 10) || 1)), done_p:0, done:false }); if(S.activeTask == null) S.activeTask = id; i.value = ''; $('#memoEstIn').value = 1; paintMemo(); save(); };
  $('#memoList').onclick = e => { const b = e.target.closest('[data-act]'); if(!b) return; const id = +b.closest('.task').dataset.id, t = S.tasks.find(x => x.id === id), a = b.dataset.act; if(!t) return; if(a === 'done'){ t.done = !t.done; if(t.done && S.activeTask === id) S.activeTask = null; } if(a === 'del'){ S.tasks = S.tasks.filter(x => x !== t); if(S.activeTask === id) S.activeTask = null; } if(a === 'focus'){ S.activeTask = S.activeTask === id ? null : id; t.done = false; } paintMemo(); save(); };
  $('#btnClearDone').onclick = () => { S.tasks = S.tasks.filter(t => !t.done); paintMemo(); save(); };
  $('#caseSearch').oninput = e => { query = e.target.value; paintFiles(); };
  $('#eraChips').onclick = e => { const c = e.target.closest('[data-era]'); if(c){ filter = c.dataset.era; paintFiles(); } };
  $('#chapters').onclick = e => { const c = e.target.closest('[data-chapter]'); if(c){ chapter = c.dataset.chapter; filter = 'all'; paintFiles(); } };
  $('#precSearch').oninput = paintList; $('#precList').onclick = e => { const r = e.target.closest('[data-code]'); if(r) pick(r.dataset.code); };
  $('#acadTabs').onclick = e => { const b = e.target.closest('[data-acad]'); if(b){ $$('#acadTabs .chip').forEach(x => x.classList.toggle('is-on', x === b)); $$('.acadpane').forEach(p => p.classList.toggle('is-on', p.id === 'acad-' + b.dataset.acad)); } };
  document.addEventListener('keydown', e => {
    const modal = !$('#caseModal').hidden ? '#caseModal' : !$('#winModal').hidden ? '#winModal' : !$('#drawer').hidden ? '#drawer' : null;
    if(e.key === 'Escape' && modal) return hideAll();
    if(e.key === 'Tab' && modal){ const f = $$('button:not(:disabled),a[href],input', $(modal)), a = f[0], z = f[f.length-1]; if(e.shiftKey && (document.activeElement === a || !$(modal).contains(document.activeElement))){ e.preventDefault(); z.focus(); } else if(!e.shiftKey && document.activeElement === z){ e.preventDefault(); a.focus(); } return; }
    if(current && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) return openFile(current + (e.key === 'ArrowRight' ? 1 : -1));
    if(e.code === 'Space' && !modal && document.body.dataset.view === 'duty' && !/^(INPUT|BUTTON|A|TEXTAREA|SUMMARY)$/.test(document.activeElement.tagName)){ e.preventDefault(); T.running ? pause() : start(); }
  });
  const wake = () => { if(document.hidden) return; tick(); if(T.running){ Snd.wake(); Snd.arm(); } else paintProgress(); };
  document.addEventListener('visibilitychange', () => document.hidden ? persist() : wake()); addEventListener('focus', wake); addEventListener('pageshow', wake);
  addEventListener('pagehide', persist); addEventListener('beforeunload', persist);
  document.addEventListener('pointerdown', () => { if(T.running) Snd.wake(); });
  let small = innerWidth <= 820; addEventListener('resize', () => { if(small !== (innerWidth <= 820)){ small = !small; buildSkyline(); } if(mapReady) view(); });
}

load(); wire(); bindSettings(); buildAcademy(); buildSkyline(); silhouettes();
if(!PRECINCTS.some(p => p.code === S.post)) S.post = PRECINCTS[Math.floor(Math.random()*PRECINCTS.length)].code;
paintAll(); say('idle');
const h0 = location.hash.slice(1); if(VIEWS.includes(h0) && h0 !== 'duty') go(h0);
if(open_() >= HALF) chapter = 'finest';
restore();
if(!S.ch2){ S.ch2 = true; if(open_() > HALF) setTimeout(() => toast('Welcome back', `Your extra hours just opened ${plural(open_() - HALF, 'new file')} in The Finest.`), 1200); save(); }
setInterval(tick, 1000);
})();
