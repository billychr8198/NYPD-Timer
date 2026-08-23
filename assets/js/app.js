/* ============================================================
   PRECINCT 60 — application logic
   ------------------------------------------------------------
   The timer never counts down by subtracting from a variable.
   It stores an absolute finish time and asks the device clock how
   much is left, so throttled background tabs, sleeping laptops and
   slow frames cannot make it drift.
   ============================================================ */
(function () {
'use strict';

const $  = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const KEY = 'precinct60.v3';
const MAX_HOURS = 50;

/* ------------------------------------------------------------------ state */
const DEFAULTS = {
  patrol:60, coffee:10, tour:40, cycle:4,
  autoBreak:false, autoWork:false,
  sound:true, vol:80, repeat:2, notify:false,
  goal:2, noMotion:false, muted:false
};

let S = {
  v:3,
  settings:Object.assign({}, DEFAULTS),
  totalMin:0,
  sessions:[],          // { t:epochMs, m:minutes, k:mode }
  tasks:[],
  activeTask:null,
  cycle:0,
  readCases:[],
  visited:[],
  seenWin:false,
  post:null,
  timer:null            // persisted so a reload can pick the shift back up
};

function load(){
  try{
    const raw = localStorage.getItem(KEY);
    if(!raw) return;
    const d = JSON.parse(raw);
    S = Object.assign(S, d);
    S.settings = Object.assign({}, DEFAULTS, d.settings || {});
  }catch(e){ console.warn('Could not read saved progress:', e); }
}
let saveHandle = null;
function save(){
  clearTimeout(saveHandle);
  saveHandle = setTimeout(() => {
    try{
      S.timer = T.running || T.remainMs !== T.planMs
        ? { mode:T.mode, running:T.running, endsAt:T.endsAt, remainMs:T.remainMs, planMs:T.planMs }
        : null;
      localStorage.setItem(KEY, JSON.stringify(S));
    }catch(e){ console.warn('Could not save progress:', e); }
  }, 220);
}

/* ------------------------------------------------------------- derived */
const hoursDone   = () => S.totalMin / 60;
const casesOpen   = () => Math.min(MAX_HOURS, Math.floor(S.totalMin / 60));
const modeMinutes = m => S.settings[m];

function rankFor(h){
  let r = RANKS[0];
  for(const x of RANKS) if(h + 1e-9 >= x.at) r = x;
  return r;
}
function dayKey(ts){
  const d = new Date(ts);
  return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
}
function focusMinutesOn(key){
  return S.sessions.reduce((a,s) => a + (s.k === 'patrol' && dayKey(s.t) === key ? s.m : 0), 0);
}
function shiftsOn(key){
  return S.sessions.reduce((a,s) => a + (s.k === 'patrol' && dayKey(s.t) === key ? 1 : 0), 0);
}
function streak(){
  const days = new Set(S.sessions.filter(s=>s.k==='patrol').map(s=>dayKey(s.t)));
  if(!days.size) return 0;
  const today = new Date(); today.setHours(0,0,0,0);
  let n = 0, probe = new Date(today);
  if(!days.has(dayKey(probe))) probe.setDate(probe.getDate()-1);
  while(days.has(dayKey(probe))){ n++; probe.setDate(probe.getDate()-1); }
  return n;
}
function bestStreak(){
  const days = Array.from(new Set(S.sessions.filter(s=>s.k==='patrol').map(s=>dayKey(s.t)))).sort();
  let best = 0, run = 0, prev = null;
  for(const k of days){
    const d = new Date(k + 'T00:00:00');
    run = (prev && (d - prev) === 86400000) ? run + 1 : 1;
    prev = d; best = Math.max(best, run);
  }
  return best;
}
function fmtHM(min){
  const h = Math.floor(min/60), m = Math.round(min%60);
  return h ? `${h}h ${m}m` : `${m}m`;
}
function clockText(ms){
  const t = Math.max(0, Math.ceil(ms/1000));
  const h = Math.floor(t/3600), m = Math.floor((t%3600)/60), s = t%60;
  const mm = String(h ? m : m).padStart(2,'0'), ss = String(s).padStart(2,'0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/* ============================================================
   AUDIO
   Sounds are decoded once, then scheduled on the AudioContext
   timeline. A scheduled buffer still fires while the tab is
   hidden, which is what makes the alarm reliable.
   ============================================================ */
const Audio_ = {
  ctx:null, buffers:{}, pending:[], ready:false,
  files:{
    shift:'assets/audio/shift-complete.mp3',
    brk:'assets/audio/break-complete.mp3',
    unlock:'assets/audio/case-unlock.mp3',
    rank:'assets/audio/rank-up.mp3',
    win:'assets/audio/city-secured.mp3',
    click:'assets/audio/ui-click.mp3'
  },

  init(){
    if(this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return;
    this.ctx = new AC();
    Object.entries(this.files).forEach(([k,url]) => {
      fetch(url).then(r => r.arrayBuffer())
        .then(b => new Promise((res,rej) => this.ctx.decodeAudioData(b,res,rej)))
        .then(buf => { this.buffers[k] = buf; this.ready = true; })
        .catch(() => {}); // falls through to the <audio> fallback below
    });
  },
  resume(){
    this.init();
    if(this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },
  gain(){
    return (S.settings.muted || !S.settings.sound) ? 0 : (S.settings.vol/100);
  },

  /** Play now (UI feedback). */
  play(key, vol){
    if(this.gain() <= 0) return;
    this._fire(key, 0, vol);
  },

  /** Schedule `delayMs` from now — survives a backgrounded tab. */
  schedule(key, delayMs, repeats){
    this.cancel();
    if(this.gain() <= 0) return;
    const n = Math.max(1, repeats || 1);
    const gap = 1.55;
    for(let i = 0; i < n; i++){
      this._fire(key, delayMs/1000 + i*gap, 1, true);
    }
  },
  cancel(){
    this.pending.forEach(src => { try{ src.stop(0); }catch(e){} });
    this.pending = [];
  },

  _fire(key, when, volMul, track){
    const buf = this.buffers[key];
    if(this.ctx && buf){
      try{
        const src = this.ctx.createBufferSource();
        const g   = this.ctx.createGain();
        src.buffer = buf;
        g.gain.value = this.gain() * (volMul == null ? 1 : volMul);
        src.connect(g).connect(this.ctx.destination);
        src.start(this.ctx.currentTime + Math.max(0, when));
        if(track) this.pending.push(src);
        return;
      }catch(e){ /* fall through */ }
    }
    // Fallback: plain <audio>. Less precise but better than silence.
    const run = () => {
      const a = new Audio(this.files[key]);
      a.volume = Math.min(1, this.gain() * (volMul == null ? 1 : volMul));
      a.play().catch(()=>{});
    };
    when > 0 ? setTimeout(run, when*1000) : run();
  }
};

/* ============================================================
   TIMER ENGINE
   ============================================================ */
const T = { mode:'patrol', running:false, endsAt:null, remainMs:0, planMs:0 };

/* A worker ticks even when the main thread is throttled. Built from a
   Blob so the whole site still works when opened straight off disk. */
let worker = null;
function startWorker(){
  if(worker) return;
  try{
    const src = 'let h=null;onmessage=e=>{if(e.data===\"go\"){clearInterval(h);h=setInterval(()=>postMessage(1),250);}else{clearInterval(h);h=null;}};';
    worker = new Worker(URL.createObjectURL(new Blob([src], {type:'text/javascript'})));
    worker.onmessage = tick;
  }catch(e){ worker = null; }
}
let fallbackInterval = null;

function setMode(m, resetOnly){
  T.mode = m;
  T.planMs = modeMinutes(m) * 60000;
  T.remainMs = T.planMs;
  T.endsAt = null;
  T.running = false;
  Audio_.cancel();
  document.body.dataset.mode = m;
  document.body.classList.remove('is-running');
  $$('.mtab').forEach(b => {
    const on = b.dataset.mode === m;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  if(!resetOnly) paintClock();
  save();
}

function startTimer(){
  Audio_.resume();
  if(T.remainMs <= 0) T.remainMs = T.planMs;
  T.endsAt = Date.now() + T.remainMs;
  T.running = true;
  document.body.classList.add('is-running');
  startWorker();
  if(worker) worker.postMessage('go');
  clearInterval(fallbackInterval);
  fallbackInterval = setInterval(tick, 250);

  Audio_.schedule(T.mode === 'patrol' ? 'shift' : 'brk', T.remainMs, S.settings.repeat);

  if(T.mode === 'patrol') assignPost();
  buddySay('running');
  paintClock();
  save();
}

function pauseTimer(){
  if(!T.running) return;
  T.remainMs = Math.max(0, T.endsAt - Date.now());
  T.running = false;
  T.endsAt = null;
  document.body.classList.remove('is-running');
  if(worker) worker.postMessage('stop');
  clearInterval(fallbackInterval);
  Audio_.cancel();
  paintClock();
  save();
}

function resetTimer(){
  const wasRunning = T.running;
  T.running = false;
  T.endsAt = null;
  T.remainMs = T.planMs = modeMinutes(T.mode) * 60000;
  document.body.classList.remove('is-running');
  if(worker) worker.postMessage('stop');
  clearInterval(fallbackInterval);
  Audio_.cancel();
  paintClock();
  save();
  if(wasRunning) toast('info','Reset','Clock is back to the top. No hours lost.');
}

function tick(){
  if(!T.running) return;
  const remain = T.endsAt - Date.now();
  if(remain <= 0){ finish(); return; }
  T.remainMs = remain;
  paintClock();
}

/** Called when a block runs out — or is skipped, or is recovered on reload. */
function finish(opts){
  opts = opts || {};
  const mode = T.mode;
  const planned = T.planMs;
  const elapsed = opts.creditMs != null ? opts.creditMs : planned;

  T.running = false;
  T.endsAt = null;
  document.body.classList.remove('is-running');
  if(worker) worker.postMessage('stop');
  clearInterval(fallbackInterval);

  const minutes = Math.round(elapsed / 60000);
  let unlocked = [];
  let rankBefore = rankFor(hoursDone()).name;

  if(minutes > 0){
    S.sessions.push({ t:Date.now(), m:minutes, k:mode });
    if(S.sessions.length > 800) S.sessions = S.sessions.slice(-800);
    if(mode === 'patrol'){
      const before = casesOpen();
      S.totalMin += minutes;
      const after = casesOpen();
      for(let i = before + 1; i <= after; i++) unlocked.push(i);
      if(S.activeTask != null){
        const t = S.tasks.find(x => x.id === S.activeTask);
        if(t){ t.done_p = (t.done_p || 0) + 1; if(t.done_p >= t.est) t.done = true; }
      }
      S.cycle++;
    }
  }

  if(!opts.silent){
    Audio_.cancel();
    if(!opts.quiet) Audio_.play(mode === 'patrol' ? 'shift' : 'brk');
    notify(mode, minutes);
  }

  /* choose what comes next */
  let next;
  if(mode === 'patrol'){
    next = (S.cycle % S.settings.cycle === 0) ? 'tour' : 'coffee';
  }else{
    next = 'patrol';
  }

  const rankAfter = rankFor(hoursDone()).name;

  paintAll();
  setMode(next, true);
  paintClock();

  if(mode === 'patrol'){
    cheer();
    buddySay('done');
    toast('good','Shift complete', minutes + ' minutes logged. ' +
      (next === 'tour' ? "Take the long break — you've earned it." : 'Ten minutes off, then we go again.'));
    unlocked.forEach((id, i) => setTimeout(() => announceCase(id), 700 + i*900));
  }else{
    buddySay('idle');
    toast('info','Break over','Back on post whenever you\u2019re ready.');
  }

  if(rankAfter !== rankBefore && minutes > 0){
    setTimeout(() => {
      Audio_.play('rank');
      buddySay('rank');
      toast('good','Promoted', 'You are now ' + rankAfter + '.');
    }, 1400);
  }

  if(casesOpen() >= MAX_HOURS && !S.seenWin){
    S.seenWin = true;
    setTimeout(showWin, 2200);
  }

  save();

  const auto = (next === 'patrol') ? S.settings.autoWork : S.settings.autoBreak;
  if(auto) setTimeout(() => { if(!T.running) startTimer(); }, 1300);
}

/* Resync the moment the tab becomes visible again. */
document.addEventListener('visibilitychange', () => {
  if(!document.hidden){ Audio_.resume(); tick(); }
});
window.addEventListener('focus', tick);
window.addEventListener('pageshow', tick);

/* Restore a shift that was in progress when the page closed. */
function restoreTimer(){
  const t = S.timer;
  if(!t || !t.mode){ setMode('patrol'); return; }
  T.mode = t.mode;
  T.planMs = t.planMs || modeMinutes(t.mode)*60000;
  document.body.dataset.mode = T.mode;
  $$('.mtab').forEach(b => {
    const on = b.dataset.mode === T.mode;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });

  if(t.running && t.endsAt){
    const remain = t.endsAt - Date.now();
    if(remain > 0){
      T.remainMs = remain;
      startTimer();
      toast('info','Picked up where you left off', clockText(remain) + ' still on the clock.');
      return;
    }
    /* It ran out while the page was closed. Credit it if that was
       recent enough to be plausible; otherwise just reset. */
    if(Date.now() - t.endsAt < 12*3600*1000){
      T.remainMs = 0;
      finish({ quiet:true });
      toast('good','Welcome back','That shift finished while you were away — it\u2019s been logged.');
      return;
    }
    setMode(t.mode);
    return;
  }
  T.remainMs = t.remainMs != null ? t.remainMs : T.planMs;
  T.running = false;
  paintClock();
}

/* -------------------------------------------------------- notifications */
function notify(mode, minutes){
  if(!S.settings.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
  const title = mode === 'patrol' ? 'Shift complete — Precinct 60' : 'Break over — Precinct 60';
  const body  = mode === 'patrol'
    ? minutes + ' minutes logged. Take your break.'
    : 'Time to get back on post.';
  try{ new Notification(title, { body, icon:'assets/img/favicon.png', tag:'precinct60' }); }catch(e){}
}

/* ============================================================
   PAINTING
   ============================================================ */
const el = {};
function cacheEls(){
  ['clockDigits','ringFill','btnGo','goLabel','cycleNum','cycleTotal','doneToday','postLine',
   'casesDone','caseFill','hoursLine','nextCaseLine','gauges','rankLabel','shieldDigits',
   'donutFg','donutVal','donutGoal','tShifts','tFocus','tStreak','todayVerdict',
   'weekBars','weekTotal','weekNote','memoList','memoEst','buddyText','buddyImg',
   'caseGrid','casesUnlockedNum','csKpis','bars14','cs14','rankList','medalGrid',
   'logBody','logNote','csHours','tickerTrack','videoGrid','faqList','precList',
   'mapStage','boroSwitch','precDetail','toaster'].forEach(id => el[id] = document.getElementById(id));
}

function paintClock(){
  const ms = T.running ? Math.max(0, T.endsAt - Date.now()) : T.remainMs;
  const txt = clockText(ms);
  el.clockDigits.textContent = txt;
  el.clockDigits.classList.toggle('is-low', T.running && ms < 60000);
  const pct = T.planMs ? (1 - ms/T.planMs) * 100 : 0;
  el.ringFill.style.width = Math.max(0, Math.min(100, pct)) + '%';
  el.goLabel.textContent = T.running ? 'Pause'
    : (T.remainMs < T.planMs ? 'Resume' : (T.mode === 'patrol' ? 'Start shift' : 'Start break'));

  const label = T.mode === 'patrol' ? 'Patrol' : (T.mode === 'coffee' ? 'Coffee Run' : 'End of Tour');
  document.title = (T.running || T.remainMs < T.planMs)
    ? `${txt} — ${label} · Precinct 60`
    : 'Precinct 60 — Your Tour of Duty';

  el.cycleNum.textContent = (S.cycle % S.settings.cycle) + 1;
  el.doneToday.textContent = shiftsOn(dayKey(Date.now()));
  el.cycleTotal.textContent = S.settings.cycle;
  $('#tabLenPatrol').textContent = S.settings.patrol + ' min';
  $('#tabLenCoffee').textContent = S.settings.coffee + ' min';
  $('#tabLenTour').textContent   = S.settings.tour + ' min';
}

function assignPost(){
  const list = window.PRECINCTS || [];
  const p = list[Math.floor(Math.random()*list.length)];
  if(p){ S.post = p.code; paintPost(); if(mapReady) paintMapState(); }
}
function paintPost(){
  const p = (window.PRECINCTS||[]).find(x => x.code === S.post);
  el.postLine.innerHTML = p
    ? `Tonight&rsquo;s post &middot; <b>${p.name}</b> &middot; ${p.boro}`
    : `Awaiting post assignment &middot; <b>Central</b>`;
}

function paintStatus(){
  const h = Math.min(MAX_HOURS, hoursDone());
  const p = h / MAX_HOURS;

  el.gauges.innerHTML = GAUGES.map(g => {
    const v = g.from + (g.to - g.from) * p;
    let txt = g.dp ? v.toFixed(g.dp) : Math.round(v).toString();
    if(g.comma) txt = Math.round(v).toLocaleString('en-US');
    const barPct = (g.invert ? p : p) * 100;
    return `<div class="gauge" style="--gc:${g.color}">
      <div class="gauge__lbl">${g.label}</div>
      <div class="gauge__val">${g.prefix||''}${txt}<small>${g.suffix||''}</small></div>
      <div class="gauge__track"><div class="gauge__bar" style="width:${barPct.toFixed(1)}%"></div></div>
      <div class="gauge__note">${g.note}</div>
    </div>`;
  }).join('');

  const c = casesOpen();
  el.casesDone.textContent = c;
  el.caseFill.style.width = (c/MAX_HOURS*100).toFixed(1) + '%';
  el.hoursLine.textContent = fmtHM(S.totalMin) + ' on the job';
  const toNext = 60 - (S.totalMin % 60);
  el.nextCaseLine.textContent = c >= MAX_HOURS
    ? 'Every file is open. The city is secure.'
    : toNext + ' min to case file #' + (c+1);

  const r = rankFor(hoursDone());
  el.rankLabel.textContent = r.name;
  el.shieldDigits.textContent = r.shield;
  el.casesUnlockedNum.textContent = c;
  el.csHours.textContent = fmtHM(S.totalMin);
}

function paintProgress(){
  const today = dayKey(Date.now());
  const mins = focusMinutesOn(today);
  const goalMin = S.settings.goal * 60;
  const pct = Math.min(1, mins/goalMin);
  el.donutFg.style.strokeDashoffset = (327 * (1-pct)).toFixed(1);
  el.donutVal.textContent = mins >= 60 ? (mins/60).toFixed(mins%60 ? 1 : 0)+'h' : mins+'m';
  el.donutGoal.textContent = S.settings.goal + 'h';
  el.tShifts.textContent = shiftsOn(today);
  el.tFocus.textContent = fmtHM(mins);
  el.tStreak.textContent = streak() + (streak() === 1 ? ' day' : ' days');

  const v = el.todayVerdict;
  if(mins === 0){ v.textContent = 'Not started'; v.className = 'pill'; }
  else if(pct >= 1){ v.textContent = 'Goal met'; v.className = 'pill is-good'; }
  else { v.textContent = Math.round(pct*100) + '% of goal'; v.className = 'pill'; }

  el.weekBars.innerHTML = buildBars(7);
  const wk = last(7).reduce((a,b)=>a+b.m,0);
  el.weekTotal.textContent = fmtHM(wk);
  el.weekNote.textContent = wk === 0
    ? 'Nothing logged this week yet. One hour today puts a bar on the board.'
    : `${fmtHM(wk)} across the last seven days — that's ${(wk/60/7).toFixed(1)} hours a day on average.`;
}

function last(n){
  const out = [];
  const base = new Date(); base.setHours(0,0,0,0);
  for(let i = n-1; i >= 0; i--){
    const d = new Date(base); d.setDate(d.getDate()-i);
    out.push({ d, key:dayKey(d), m:focusMinutesOn(dayKey(d)) });
  }
  return out;
}
function buildBars(n){
  const days = last(n);
  const goalMin = S.settings.goal*60;
  const max = Math.max(goalMin, ...days.map(d=>d.m), 60);
  const today = dayKey(Date.now());
  return days.map(d => {
    const h = d.m ? Math.max(3, d.m/max*100) : 2;
    const cls = [d.m ? '' : 'is-zero', d.key === today ? 'is-today' : ''].join(' ');
    const lbl = n > 7
      ? (d.d.getDate() === 1 || n <= 14 ? d.d.getDate() : '')
      : ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.d.getDay()];
    return `<div class="bar ${d.m >= goalMin ? 'is-goal' : ''}">
      <div class="bar__val">${d.m ? (d.m>=60 ? (d.m/60).toFixed(1)+'h' : d.m+'m') : ''}</div>
      <div class="bar__stack"><div class="bar__fill ${cls}" style="height:${h}%"></div></div>
      <div class="bar__lbl">${lbl}</div>
    </div>`;
  }).join('');
}

/* ------------------------------------------------------------- memo book */
function paintMemo(){
  el.memoList.innerHTML = S.tasks.map(t => `
    <li class="memoitem ${t.done?'is-done':''} ${S.activeTask===t.id?'is-active':''}" data-id="${t.id}">
      <button class="memoitem__chk" data-act="done" aria-label="Mark finished">
        <svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12l6 6L20 5"/></svg>
      </button>
      <span class="memoitem__txt">${esc(t.txt)}</span>
      <span class="memoitem__pips"><b>${t.done_p||0}</b>/${t.est}</span>
      <button class="memoitem__go" data-act="focus">${S.activeTask===t.id?'On it':'Work on'}</button>
      <button class="memoitem__del" data-act="del" aria-label="Delete">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/></svg>
      </button>
    </li>`).join('');
  const done = S.tasks.reduce((a,t)=>a+(t.done_p||0),0);
  const est  = S.tasks.reduce((a,t)=>a+t.est,0);
  el.memoEst.textContent = `${done} / ${est} shifts`;
}
function esc(s){
  return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

/* ---------------------------------------------------------------- mascot */
let buddyMood = 'idle';
function buddySay(mood){
  buddyMood = mood || buddyMood;
  const pool = BUDDY[buddyMood] || BUDDY.idle;
  el.buddyText.innerHTML = pool[Math.floor(Math.random()*pool.length)];
}
function cheer(){
  el.buddyImg.classList.remove('is-cheer');
  void el.buddyImg.offsetWidth;
  el.buddyImg.classList.add('is-cheer');
}

/* ---------------------------------------------------------------- toasts */
function toast(kind, title, msg){
  const d = document.createElement('div');
  d.className = 'toast toast--' + kind;
  d.innerHTML = `<b>${esc(title)}</b><span>${esc(msg)}</span>`;
  el.toaster.appendChild(d);
  setTimeout(() => { d.classList.add('is-out'); setTimeout(()=>d.remove(), 320); }, 5200);
}

/* ============================================================
   CASE FILES
   ============================================================ */
let caseFilter = { q:'', era:'all' };

function paintCases(freshId){
  const open = casesOpen();
  const eras = ['all', ...Array.from(new Set(CASE_FILES.map(c=>c.era)))];
  if(!$('#eraChips').children.length){
    $('#eraChips').innerHTML = eras.map(e =>
      `<button class="chip ${e==='all'?'is-on':''}" data-era="${esc(e)}">${e==='all'?'All eras':esc(e.replace(/\s*\(.*\)/,''))}</button>`
    ).join('');
  }

  const q = caseFilter.q.toLowerCase();
  const list = CASE_FILES.filter(c => {
    if(caseFilter.era !== 'all' && c.era !== caseFilter.era) return false;
    if(!q) return true;
    return (c.title + ' ' + c.category + ' ' + c.era + ' ' + (c.year||'')).toLowerCase().includes(q);
  });

  el.caseGrid.innerHTML = list.map(c => {
    const unlocked = c.id <= open;
    if(!unlocked){
      return `<div class="folder folder--locked">
        <div class="folder__top"><span class="folder__no">FILE ${String(c.id).padStart(2,'0')}</span>
          <span class="folder__cat">${esc(c.category)}</span></div>
        <div class="folder__body">
          <h3 class="folder__title">Sealed</h3>
          <p class="folder__hook">${esc(c.hook)}</p>
          <div class="folder__foot"><span class="folder__lock">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 018 0v3"/></svg>
            Unlocks at ${c.id}h</span></div>
        </div></div>`;
    }
    return `<button class="folder folder--open ${freshId===c.id?'is-fresh':''}" data-case="${c.id}">
      <div class="folder__top"><span class="folder__no">FILE ${String(c.id).padStart(2,'0')}</span>
        <span class="folder__cat">${esc(c.category)}</span></div>
      <div class="folder__body">
        <h3 class="folder__title">${esc(c.title)}</h3>
        <p class="folder__hook">${esc(c.hook)}</p>
        <div class="folder__foot"><span>${c.year||''}</span><span>Read file &rarr;</span></div>
      </div>
      <span class="stamp">Case Closed</span>
      <div class="folder__thumb" style="background-image:url('${c.img}')"></div>
    </button>`;
  }).join('') || `<p style="color:var(--txt-3);grid-column:1/-1;padding:26px 0">No files match that search.</p>`;
}

function announceCase(id){
  const c = CASE_FILES.find(x => x.id === id);
  if(!c) return;
  Audio_.play('unlock');
  toast('good','Case file unsealed', `#${id} — ${c.title}`);
  if($('#view-cases').classList.contains('is-on')) paintCases(id);
}

let openCaseId = null;
function openCase(id){
  const c = CASE_FILES.find(x => x.id === id);
  if(!c || id > casesOpen() || id < 1) return;
  openCaseId = id;
  if(!S.readCases.includes(id)){ S.readCases.push(id); save(); paintCompstat(); }
  const open = casesOpen();
  const box = $('#caseModalBox');
  box.innerHTML = `
    <button class="cf__close" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    <div class="cf__hero" style="background-image:url('${c.img}')"></div>
    <div class="cf__head">
      <div class="cf__meta"><span>File ${String(c.id).padStart(2,'0')}</span><em>${esc(c.category)}</em>${c.year?`<span style="background:transparent;color:var(--navy-700);padding:0">${c.year}</span>`:''}</div>
      <h2 class="cf__title">${esc(c.title)}</h2>
      <p class="cf__era">${esc(c.era)}</p>
    </div>
    <div class="cf__body">
      <div class="cf__sec"><h4>Background <i>How it began</i></h4><p>${esc(c.background)}</p></div>
      <div class="cf__sec"><h4>The Incident <i>What happened</i></h4><p>${esc(c.incident)}</p></div>
      <div class="cf__sec"><h4>The Investigation <i>The police work</i></h4><p>${esc(c.investigation)}</p></div>
      <div class="cf__sec"><h4>The Aftermath <i>What changed</i></h4><p>${esc(c.aftermath)}</p></div>
      <div class="cf__foot">
        <span>NYPD Chronicles &middot; File ${c.id} of 50</span>
        <div class="cf__nav">
          <button data-nav="-1" ${id<=1?'disabled':''}>&larr; Previous</button>
          <button data-nav="1" ${id>=open?'disabled':''}>Next &rarr;</button>
        </div>
      </div>
    </div>`;
  const modal = $('#caseModal');
  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  box.scrollTop = 0;
  box.querySelector('.cf__close').onclick = closeCase;
  box.querySelectorAll('[data-nav]').forEach(b => {
    b.onclick = () => openCase(id + Number(b.dataset.nav));
  });
}
function closeCase(){
  openCaseId = null;
  $('#caseModal').hidden = true;
  document.body.style.overflow = '';
}

/* ------------------------------------------------------------- win modal */
function showWin(){
  Audio_.play('win');
  const days = new Set(S.sessions.filter(s=>s.k==='patrol').map(s=>dayKey(s.t))).size;
  $('#winBox').innerHTML = `
    <img src="assets/img/nypd-patch.svg" alt="" class="win__patch">
    <div class="win__kicker">Office of the Mayor &middot; City of New York</div>
    <h2 class="win__title">City Secured</h2>
    <p class="win__sub">Fifty hours. Fifty cases. Every file in the room is open, and New York City has recorded its safest year since records began.</p>
    <div class="win__stats">
      <div class="win__stat"><b>50</b><i>Cases closed</i></div>
      <div class="win__stat"><b>99.4</b><i>Safety index</i></div>
      <div class="win__stat"><b>100%</b><i>Integrity</i></div>
      <div class="win__stat"><b>${days}</b><i>Days on duty</i></div>
    </div>
    <p class="win__note">The Commissioner's office notes for the record that not one hour of this was luck. You sat down, you started the clock, and you came back the next day. That is the entire method, and it works on anything.<br><br>Your rank is <b style="color:var(--gold)">Police Commissioner</b>. The timer keeps running as long as you need it.</p>
    <button class="solidbtn" id="winClose">Back to duty</button>`;
  $('#winModal').hidden = false;
  document.body.style.overflow = 'hidden';
  $('#winClose').onclick = () => { $('#winModal').hidden = true; document.body.style.overflow=''; };
}

/* ============================================================
   PATROL MAP
   ============================================================ */
let mapReady = false, mapSel = null, mapBoro = 'All';
const view = { x:0, y:0, w:1000, h:1000, base:null };

function buildMap(){
  if(mapReady) return;
  const vb = (window.MAP_VIEWBOX || '0 0 1000 1000').split(' ').map(Number);
  view.base = { x:vb[0], y:vb[1], w:vb[2], h:vb[3] };
  Object.assign(view, view.base);

  const byCode = {};
  (window.PRECINCTS||[]).forEach(p => byCode[p.code] = p);

  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox', window.MAP_VIEWBOX);
  svg.setAttribute('role','img');
  svg.setAttribute('aria-label','Map of the 78 NYPD precincts');
  const gShapes = document.createElementNS('http://www.w3.org/2000/svg','g');
  const gLabels = document.createElementNS('http://www.w3.org/2000/svg','g');

  (window.MAP_SHAPES||[]).forEach(s => {
    const path = document.createElementNS('http://www.w3.org/2000/svg','path');
    path.setAttribute('d', s.d);
    path.setAttribute('class','prec');
    path.dataset.code = s.code;
    const p = byCode[s.code];
    path.innerHTML = `<title>${p ? p.name + ' — ' + p.boro : 'Precinct ' + s.code}</title>`;
    gShapes.appendChild(path);

    const t = document.createElementNS('http://www.w3.org/2000/svg','text');
    t.setAttribute('x', s.cx); t.setAttribute('y', s.cy + 3);
    t.setAttribute('class','preclbl'); t.dataset.code = s.code;
    t.textContent = s.code;
    gLabels.appendChild(t);
  });
  gLabels.setAttribute('class','preclbls');
  svg.appendChild(gShapes); svg.appendChild(gLabels);
  el.mapStage.insertBefore(svg, el.mapStage.firstChild);

  svg.addEventListener('click', e => {
    const p = e.target.closest('.prec');
    if(p) selectPrecinct(p.dataset.code);
  });

  /* pan + zoom */
  let drag = null;
  const pt = e => ({ x:(e.touches?e.touches[0]:e).clientX, y:(e.touches?e.touches[0]:e).clientY });
  const down = e => {
    drag = Object.assign(pt(e), { vx:view.x, vy:view.y, moved:false });
    el.mapStage.classList.add('is-drag');
  };
  const move = e => {
    if(!drag) return;
    const q = pt(e), r = svg.getBoundingClientRect();
    const dx = (q.x - drag.x) * (view.w / r.width);
    const dy = (q.y - drag.y) * (view.h / r.height);
    if(Math.abs(q.x-drag.x) + Math.abs(q.y-drag.y) > 4) drag.moved = true;
    view.x = drag.vx - dx; view.y = drag.vy - dy;
    applyView(svg);
    if(e.cancelable) e.preventDefault();
  };
  const up = () => { drag = null; el.mapStage.classList.remove('is-drag'); };
  svg.addEventListener('mousedown', down);
  window.addEventListener('mousemove', move);
  window.addEventListener('mouseup', up);
  svg.addEventListener('touchstart', down, {passive:true});
  svg.addEventListener('touchmove', move, {passive:false});
  svg.addEventListener('touchend', up);
  svg.addEventListener('wheel', e => {
    e.preventDefault();
    const r = svg.getBoundingClientRect();
    const fx = (e.clientX - r.left)/r.width, fy = (e.clientY - r.top)/r.height;
    zoomAt(svg, fx, fy, e.deltaY > 0 ? 1.16 : 1/1.16);
  }, {passive:false});

  /* borough filter */
  const boros = ['All', ...Array.from(new Set((window.PRECINCTS||[]).map(p=>p.boro)))];
  el.boroSwitch.innerHTML = boros.map(b =>
    `<button class="chip ${b==='All'?'is-on':''}" data-boro="${esc(b)}">${esc(b)}</button>`).join('');
  el.boroSwitch.addEventListener('click', e => {
    const b = e.target.closest('[data-boro]');
    if(!b) return;
    mapBoro = b.dataset.boro;
    $$('#boroSwitch .chip').forEach(c => c.classList.toggle('is-on', c === b));
    paintMapState(); paintPrecList();
  });

  mapReady = true;
  paintMapState();
  paintPrecList();
}
function applyView(svg){
  svg = svg || el.mapStage.querySelector('svg');
  if(!svg) return;
  svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${view.h}`);
  /* SVG text scales with the viewBox, so the font size has to shrink in step
     with the zoom to keep the numbers legible rather than enormous. */
  const g = svg.querySelector('.preclbls');
  if(g){
    const k = view.w / view.base.w;
    g.style.fontSize = (9 * k).toFixed(2) + 'px';
    g.style.strokeWidth = (2.4 * k).toFixed(2) + 'px';
  }
}
function zoomAt(svg, fx, fy, k){
  const nw = Math.max(view.base.w*0.08, Math.min(view.base.w*1.4, view.w*k));
  const nh = nw * (view.base.h/view.base.w);
  view.x += (view.w - nw)*fx;
  view.y += (view.h - nh)*fy;
  view.w = nw; view.h = nh;
  applyView(svg);
}
function paintMapState(){
  $$('.prec').forEach(p => {
    const code = p.dataset.code;
    const rec = (window.PRECINCTS||[]).find(x => x.code === code);
    p.classList.toggle('is-post', code === S.post);
    p.classList.toggle('is-sel', code === mapSel);
    p.classList.toggle('is-dim', mapBoro !== 'All' && (!rec || rec.boro !== mapBoro));
  });
}
function paintPrecList(){
  const q = ($('#precSearch').value || '').toLowerCase();
  const groups = {};
  (window.PRECINCTS||[]).forEach(p => {
    if(mapBoro !== 'All' && p.boro !== mapBoro) return;
    if(q && !(p.name + ' ' + p.hoods.join(' ') + ' ' + p.boro).toLowerCase().includes(q)) return;
    (groups[p.boro] = groups[p.boro] || []).push(p);
  });
  el.precList.innerHTML = Object.entries(groups).map(([b, list]) =>
    `<div class="precgroup">${esc(b)}</div>` + list.map(p =>
      `<button class="precrow ${p.code===mapSel?'is-on':''}" data-code="${p.code}">
        <b>${esc(p.name)}</b><i>${esc(p.hoods.slice(0,3).join(' \u00b7 '))}</i></button>`
    ).join('')).join('') || '<p style="padding:16px;color:var(--txt-3);font-size:13px">Nothing matches that search.</p>';
}
function selectPrecinct(code){
  mapSel = code;
  const p = (window.PRECINCTS||[]).find(x => x.code === code);
  if(!p) return;
  if(!S.visited.includes(code)){ S.visited.push(code); save(); paintCompstat(); }
  paintMapState(); paintPrecList();

  const d = el.precDetail;
  d.hidden = false;
  d.innerHTML = `
    <div class="pd__top">
      <div style="display:flex;gap:16px;align-items:flex-start">
        <div class="pd__no">${esc(p.code || '—')}</div>
        <div><div class="pd__name">${esc(p.name)}</div><div class="pd__boro">${esc(p.boro)}</div></div>
      </div>
      <button class="ghostbtn sm pd__close">Close</button>
    </div>
    <div class="pd__hoods">${p.hoods.map(h=>`<span class="pd__hood">${esc(h)}</span>`).join('')}</div>
    <div class="pd__body">${p.desc.map(x=>`<p>${esc(x)}</p>`).join('')}</div>
    ${!(window.MAP_SHAPES||[]).some(s=>s.code===p.code)
      ? `<p class="pd__flag">This command is newer than the boundary data behind the map, so it has no shape to highlight yet. Everything written above still applies.</p>` : ''}`;
  d.querySelector('.pd__close').onclick = () => { d.hidden = true; mapSel = null; paintMapState(); paintPrecList(); };
  d.scrollIntoView({ behavior:'smooth', block:'nearest' });

  const shape = (window.MAP_SHAPES||[]).find(s => s.code === code);
  const svg = el.mapStage.querySelector('svg');
  if(shape && svg){
    view.w = view.base.w * 0.22;
    view.h = view.base.h * 0.22;
    view.x = shape.cx - view.w/2;
    view.y = shape.cy - view.h/2;
    applyView(svg);
  }
}

/* ============================================================
   COMPSTAT
   ============================================================ */
function paintCompstat(){
  const h = hoursDone();
  const wk = last(7).reduce((a,b)=>a+b.m,0);
  const prevWk = (() => {
    let m = 0; const base = new Date(); base.setHours(0,0,0,0);
    for(let i = 13; i >= 7; i--){ const d = new Date(base); d.setDate(d.getDate()-i); m += focusMinutesOn(dayKey(d)); }
    return m;
  })();
  const delta = prevWk ? Math.round((wk-prevWk)/prevWk*100) : (wk ? 100 : 0);
  const days = new Set(S.sessions.filter(s=>s.k==='patrol').map(s=>dayKey(s.t))).size;

  el.csKpis.innerHTML = [
    ['Total on duty', fmtHM(S.totalMin), `${(h/MAX_HOURS*100).toFixed(0)}% of the 50-hour campaign`],
    ['Cases closed', casesOpen()+' / 50', `${MAX_HOURS-casesOpen()} files still sealed`],
    ['This week', fmtHM(wk), (delta>=0?'<b>&#9650; '+delta+'%</b>':'&#9660; '+Math.abs(delta)+'%')+' vs last week'],
    ['Current streak', streak()+'d', 'Best run: '+bestStreak()+' days'],
    ['Days on duty', days, days ? `Averaging ${fmtHM(S.totalMin/days)} a day` : 'No shifts logged yet'],
    ['Current rank', rankFor(h).name, 'Shield '+rankFor(h).shield]
  ].map(([l,v,s]) => `<div class="kpi"><div class="kpi__lbl">${l}</div><div class="kpi__val">${v}</div><div class="kpi__sub">${s}</div></div>`).join('');

  el.bars14.innerHTML = buildBars(14);
  el.cs14.textContent = fmtHM(last(14).reduce((a,b)=>a+b.m,0));

  el.rankList.innerHTML = RANKS.map((r,i) => {
    const got = h + 1e-9 >= r.at;
    const now = rankFor(h).name === r.name;
    return `<li class="${got?'is-got':''} ${now?'is-now':''}">
      <span class="ranks__pip">${i+1}</span>
      <span class="ranks__name">${r.name}</span>
      <span class="ranks__at">${r.at}h</span></li>`;
  }).join('');

  const stats = {
    totalMin:S.totalMin, hours:h, cases:casesOpen(),
    bestStreak:bestStreak(),
    bestDayShifts:Math.max(0, ...Array.from(new Set(S.sessions.map(s=>dayKey(s.t)))).map(shiftsOn)),
    early:S.sessions.some(s => s.k==='patrol' && new Date(s.t).getHours() < 8),
    late:S.sessions.some(s => s.k==='patrol' && new Date(s.t).getHours() >= 23),
    read:S.readCases.length, visited:S.visited.length
  };
  el.medalGrid.innerHTML = MEDALS.map(m => {
    const got = !!m.test(stats);
    return `<div class="medal ${got?'is-got':''}" title="${esc(m.desc)}">
      <div class="medal__ribbon" style="--a:${m.r[0]};--b:${m.r[1]};--c:${m.r[2]}"></div>
      <div class="medal__nm">${m.name}</div><div class="medal__ds">${m.desc}</div></div>`;
  }).join('');

  const rows = S.sessions.slice(-50).reverse();
  el.logBody.innerHTML = rows.length ? rows.map(s => {
    const d = new Date(s.t);
    const label = s.k === 'patrol' ? 'Patrol' : (s.k === 'coffee' ? 'Coffee Run' : 'End of Tour');
    return `<tr>
      <td>${d.toLocaleDateString(undefined,{month:'short',day:'numeric'})} ${d.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'})}</td>
      <td class="${s.k==='patrol'?'tagw':'tagb'}">${label}</td>
      <td>${s.m} min</td>
      <td>${s.k==='patrol' ? 'Logged' : 'Rested'}</td></tr>`;
  }).join('') : `<tr><td colspan="4" class="log__empty">Nothing logged yet. Your first finished block shows up here.</td></tr>`;
  el.logNote.textContent = S.sessions.length > 50
    ? `Showing the 50 most recent of ${S.sessions.length} blocks.` : 'Every block you have finished.';
}

/* ============================================================
   ACADEMY
   ============================================================ */
function buildAcademy(){
  el.videoGrid.innerHTML = VIDEOS.map(v => `
    <article class="vid">
      <div class="vid__frame" data-yt="${v.id}">
        <button class="vid__play" aria-label="Play ${esc(v.title)}">
          <svg viewBox="0 0 68 48"><path d="M66.5 7.7a8.6 8.6 0 00-6-6C55 0 34 0 34 0S13 0 7.5 1.7a8.6 8.6 0 00-6 6A90 90 0 000 24a90 90 0 001.5 16.3 8.6 8.6 0 006 6C13 48 34 48 34 48s21 0 26.5-1.7a8.6 8.6 0 006-6A90 90 0 0068 24a90 90 0 00-1.5-16.3z" fill="#c8102e"/><path d="M27 34l18-10-18-10z" fill="#fff"/></svg>
          <span>Play video</span>
        </button>
      </div>
      <div class="vid__meta">
        <span class="vid__tag">${esc(v.tag)}</span>
        <h4>${esc(v.title)}</h4>
        <p>${esc(v.desc)}</p>
        ${v.warn ? `<p class="vid__warn">Heads up: ${esc(v.warn)}</p>` : ''}
      </div>
    </article>`).join('');

  el.videoGrid.addEventListener('click', e => {
    const btn = e.target.closest('.vid__play');
    if(!btn) return;
    const frame = btn.parentElement;
    const id = frame.dataset.yt;
    frame.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0"
      title="YouTube video" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      allowfullscreen loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  });

  el.faqList.innerHTML = FAQ.map(f =>
    `<details class="faqitem"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('');

  el.tickerTrack.innerHTML = (TICKER.join(' &nbsp;&bull;&nbsp; ') + ' &nbsp;&bull;&nbsp; ').repeat(2);
}

/* ============================================================
   SETTINGS
   ============================================================ */
function bindSettings(){
  const map = { patrol:'setPatrol', coffee:'setCoffee', tour:'setTour', cycle:'setCycle', goal:'setGoal' };
  Object.entries(map).forEach(([k,id]) => {
    const inp = document.getElementById(id);
    inp.value = S.settings[k];
    const commit = () => {
      let v = parseInt(inp.value, 10);
      const min = Number(inp.min), max = Number(inp.max);
      if(isNaN(v)) v = DEFAULTS[k];
      v = Math.max(min, Math.min(max, v));
      inp.value = v;
      S.settings[k] = v;
      if(!T.running && (k === T.mode)) setMode(T.mode);
      paintClock(); paintProgress(); save();
    };
    inp.addEventListener('change', commit);
    inp.addEventListener('blur', commit);
    inp.closest('.stepper').querySelectorAll('[data-step]').forEach(b => {
      b.addEventListener('click', () => {
        inp.value = (parseInt(inp.value,10) || 0) + Number(b.dataset.step);
        commit(); Audio_.play('click', .5);
      });
    });
  });

  $$('[data-preset]').forEach(b => b.addEventListener('click', () => {
    const [p,c,t,n] = b.dataset.preset.split(',').map(Number);
    Object.assign(S.settings, { patrol:p, coffee:c, tour:t, cycle:n });
    ['setPatrol','setCoffee','setTour','setCycle'].forEach((id,i) => {
      document.getElementById(id).value = [p,c,t,n][i];
    });
    if(!T.running) setMode(T.mode);
    paintClock(); save();
    toast('info','Preset applied', `${p} minutes on, ${c} off, ${t} long.`);
  }));

  const toggles = { setAutoBreak:'autoBreak', setAutoWork:'autoWork', setSound:'sound', setNotify:'notify', setMotion:'noMotion' };
  Object.entries(toggles).forEach(([id,k]) => {
    const inp = document.getElementById(id);
    inp.checked = !!S.settings[k];
    inp.addEventListener('change', () => {
      S.settings[k] = inp.checked;
      if(k === 'noMotion') document.body.classList.toggle('no-motion', inp.checked);
      if(k === 'notify' && inp.checked) askNotify();
      if(k === 'sound') Audio_.resume();
      save();
    });
  });
  document.body.classList.toggle('no-motion', !!S.settings.noMotion);

  const vol = $('#setVol'), rep = $('#setRepeat');
  vol.value = S.settings.vol; $('#volVal').textContent = S.settings.vol + '%';
  rep.value = S.settings.repeat; $('#repVal').textContent = S.settings.repeat + '\u00d7';
  vol.addEventListener('input', () => { S.settings.vol = +vol.value; $('#volVal').textContent = vol.value + '%'; save(); });
  vol.addEventListener('change', () => Audio_.play('click'));
  rep.addEventListener('input', () => { S.settings.repeat = +rep.value; $('#repVal').textContent = rep.value + '\u00d7'; save(); });

  $('#btnTestSound').addEventListener('click', () => {
    Audio_.resume();
    if(S.settings.muted){ toast('info','Sound is muted','Use the speaker icon at the top right to unmute.'); return; }
    setTimeout(() => Audio_.play('shift'), 90);
  });

  $('#btnWipe').addEventListener('click', () => {
    if(!confirm('This erases every hour, case file, rank and task saved on this device. There is no undo.\n\nAre you sure?')) return;
    localStorage.removeItem(KEY);
    location.reload();
  });

  $('#btnExport').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(S, null, 2)], { type:'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'precinct60-progress.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });

  updateNotifyNote();
}
function askNotify(){
  if(!('Notification' in window)){ toast('info','Not available','This browser does not support desktop notifications.'); return; }
  Notification.requestPermission().then(updateNotifyNote);
}
function updateNotifyNote(){
  const n = $('#notifyNote');
  if(!('Notification' in window)){ n.textContent = 'This browser does not support notifications.'; return; }
  n.textContent = Notification.permission === 'granted'
    ? 'Notifications are allowed.'
    : (Notification.permission === 'denied'
      ? 'Your browser is blocking notifications for this site. You can change that in the padlock menu in the address bar.'
      : 'You will be asked for permission when you switch this on.');
}

function openDrawer(){ $('#drawer').hidden = false; $('#scrim').hidden = false; document.body.style.overflow='hidden'; }
function closeDrawer(){ $('#drawer').hidden = true; $('#scrim').hidden = true; document.body.style.overflow=''; }

/* ============================================================
   ROUTING + EVENTS
   ============================================================ */
function go(name){
  $$('.view').forEach(v => v.classList.toggle('is-on', v.id === 'view-' + name));
  $$('.nav__btn').forEach(b => b.classList.toggle('is-on', b.dataset.go === name));
  $('#nav').classList.remove('is-open');
  if(name === 'cases') paintCases();
  if(name === 'map'){ buildMap(); requestAnimationFrame(() => applyView()); }
  if(name === 'compstat') paintCompstat();
  window.scrollTo({ top:0, behavior:'smooth' });
  history.replaceState(null, '', '#' + name);
}

function paintAll(){
  paintStatus(); paintProgress(); paintMemo(); paintPost();
  if($('#view-cases').classList.contains('is-on')) paintCases();
  if($('#view-compstat').classList.contains('is-on')) paintCompstat();
}

function wire(){
  document.addEventListener('click', e => {
    const nav = e.target.closest('[data-go]');
    if(nav){ e.preventDefault(); go(nav.dataset.go); }
  });
  $('#btnMenu').addEventListener('click', () => $('#nav').classList.toggle('is-open'));

  $$('.mtab').forEach(b => b.addEventListener('click', () => {
    if(T.running && !confirm('That will stop the clock and lose the time on this block. Switch anyway?')) return;
    Audio_.resume();
    setMode(b.dataset.mode);
    buddySay(b.dataset.mode === 'patrol' ? 'idle' : 'break');
  }));

  $('#btnGo').addEventListener('click', () => {
    Audio_.resume();
    T.running ? pauseTimer() : startTimer();
  });
  $('#btnReset').addEventListener('click', resetTimer);
  $('#btnSkip').addEventListener('click', () => {
    if(!confirm('Finish this block now and move on?\n\nYou will be credited for the time already spent.')) return;
    const spent = T.running ? (T.planMs - Math.max(0, T.endsAt - Date.now())) : (T.planMs - T.remainMs);
    finish({ creditMs:Math.max(0, spent) });
  });

  $('#btnSettings').addEventListener('click', openDrawer);
  $('#btnCloseDrawer').addEventListener('click', closeDrawer);
  $('#scrim').addEventListener('click', closeDrawer);
  $('#btnSound').addEventListener('click', () => {
    S.settings.muted = !S.settings.muted;
    document.body.classList.toggle('is-muted', S.settings.muted);
    if(!S.settings.muted){ Audio_.resume(); Audio_.play('click'); }
    save();
  });
  document.body.classList.toggle('is-muted', !!S.settings.muted);

  /* memo book */
  $('#memoForm').addEventListener('submit', e => {
    e.preventDefault();
    const txt = $('#memoInput').value.trim();
    if(!txt) return;
    const est = Math.max(1, Math.min(20, parseInt($('#memoEstIn').value,10) || 1));
    const id = Date.now();
    S.tasks.push({ id, txt, est, done_p:0, done:false });
    if(S.activeTask == null) S.activeTask = id;
    $('#memoInput').value = ''; $('#memoEstIn').value = 1;
    paintMemo(); save(); Audio_.play('click');
  });
  el.memoList.addEventListener('click', e => {
    const btn = e.target.closest('[data-act]');
    if(!btn) return;
    const id = Number(btn.closest('.memoitem').dataset.id);
    const t = S.tasks.find(x => x.id === id);
    if(!t) return;
    if(btn.dataset.act === 'done') t.done = !t.done;
    if(btn.dataset.act === 'del'){ S.tasks = S.tasks.filter(x => x.id !== id); if(S.activeTask===id) S.activeTask=null; }
    if(btn.dataset.act === 'focus') S.activeTask = (S.activeTask === id ? null : id);
    paintMemo(); save(); Audio_.play('click', .6);
  });
  $('#btnClearDone').addEventListener('click', () => {
    S.tasks = S.tasks.filter(t => !t.done);
    paintMemo(); save();
  });

  /* cases */
  el.caseGrid.addEventListener('click', e => {
    const f = e.target.closest('[data-case]');
    if(f) openCase(Number(f.dataset.case));
  });
  $('#caseSearch').addEventListener('input', e => { caseFilter.q = e.target.value; paintCases(); });
  $('#eraChips').addEventListener('click', e => {
    const c = e.target.closest('[data-era]');
    if(!c) return;
    caseFilter.era = c.dataset.era;
    $$('#eraChips .chip').forEach(x => x.classList.toggle('is-on', x === c));
    paintCases();
  });
  $('#caseModal').addEventListener('click', e => { if(e.target.id === 'caseModal') closeCase(); });

  /* map */
  $('#precSearch').addEventListener('input', paintPrecList);
  el.precList.addEventListener('click', e => {
    const r = e.target.closest('[data-code]');
    if(r) selectPrecinct(r.dataset.code);
  });
  $('#btnMapReset').addEventListener('click', () => {
    Object.assign(view, view.base);
    applyView();
  });

  /* academy tabs */
  $('#acadTabs').addEventListener('click', e => {
    const b = e.target.closest('[data-acad]');
    if(!b) return;
    $$('.acadtab').forEach(x => x.classList.toggle('is-on', x === b));
    $$('.acadpane').forEach(p => p.classList.toggle('is-on', p.id === 'acad-' + b.dataset.acad));
  });

  $('#buddyMore').addEventListener('click', () => { buddySay(); Audio_.play('click', .5); });

  /* keyboard */
  document.addEventListener('keydown', e => {
    if(e.key === 'Escape'){
      if(!$('#caseModal').hidden) closeCase();
      else if(!$('#winModal').hidden){ $('#winModal').hidden = true; document.body.style.overflow=''; }
      else if(!$('#drawer').hidden) closeDrawer();
      return;
    }
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if(typing) return;
    if(e.code === 'Space'){ e.preventDefault(); T.running ? pauseTimer() : startTimer(); }
    if(e.key === 'r' || e.key === 'R') resetTimer();
    if(openCaseId && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')){
      openCase(openCaseId + (e.key === 'ArrowRight' ? 1 : -1));
    }
  });

  window.addEventListener('beforeunload', () => {
    try{
      S.timer = { mode:T.mode, running:T.running, endsAt:T.endsAt, remainMs:T.remainMs, planMs:T.planMs };
      localStorage.setItem(KEY, JSON.stringify(S));
    }catch(e){}
  });
}

/* ============================================================
   BOOT
   ============================================================ */
function boot(){
  cacheEls();
  load();
  wire();
  bindSettings();
  buildAcademy();
  paintAll();
  restoreTimer();
  buddySay('idle');
  if(!S.post) assignPost(); else paintPost();

  const hash = (location.hash || '#duty').slice(1);
  if(['duty','cases','map','academy','compstat'].includes(hash)) go(hash);

  /* A slow heartbeat catches the rare case where both the worker and the
     interval get frozen — a laptop lid closing, for instance. */
  setInterval(tick, 1000);
  setInterval(() => { if(!T.running) paintProgress(); }, 60000);
}

document.readyState === 'loading'
  ? document.addEventListener('DOMContentLoaded', boot)
  : boot();

})();
