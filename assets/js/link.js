/* The link with The Magic of America, and the account window.
   Both sites live on the same address, so this page can read today's list from the browser. With an account the list
   also arrives on other devices. The patrols themselves are read by The Magic of America (js/focus.js there). */
(() => {
  'use strict';
  const U = window.P60, C = window.P60Cloud, { $, $$, esc, fmt, pad, embed } = U;
  const AM = 'magic-of-america-2027', ASK = 'precinct60-request';
  const home = U.home = location.protocol.startsWith('http') ? new URL('../magicamerica/', location.href).href.split('?')[0] : 'https://billychr8198.github.io/magicamerica/';
  const out = embed ? ' target="_top"' : '';
  $$('[data-planner]').forEach(a => { a.href = `${home}#${a.dataset.planner}`; if(embed) a.target = '_top'; });
  const json = k => U.jsonOf(U.ls(k)), dur = g => fmt(U.segMs(g)/6e4);
  const hm = t => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const in2027 = () => U.dayKey().startsWith('2027');

  /* ---------- what The Magic of America knows ---------- */
  const BASIC = [['work','Work',1],['study','Study',1],['health','Health',0],['home','Home',0],['people','People',0],['rest','Rest',0]].map(([id, t, h]) => ({ id, t, h:!!h, u:0 }));
  const newest = (...L) => { const m = new Map(); L.flat().forEach(q => { if(q && q.id && (!m.has(q.id) || (q.u || 1) >= (m.get(q.id).u || 1))) m.set(q.id, q); }); return [...m.values()]; };
  function planner(){
    const a = json(`${AM}-account`), uid = U.acct ? U.acct.uid : null, day = U.dayKey();
    const here = a ? (uid && uid !== a.uid ? null : json(`${AM}-u-${a.uid}`)) : json(AM), cl = C.am && C.am.day === day ? C.am : null;
    const d = (here && here.days && here.days[day]) || {}, del = { ...((cl && cl.del) || {}) };
    for(const [k, v] of Object.entries(d.del || {})) del[k] = Math.max(del[k] || 0, v);
    return {
      on:!!(here || a || (cl && cl.on) || (U.S.link && U.S.link.k)),
      tasks:newest((cl && cl.t) || [], d.t || []).filter(t => t.x && !(del[t.id] >= (t.u || 1))).sort((x, y) => (x.s == null ? 9999 : x.s) - (y.s == null ? 9999 : y.s)),
      cats:newest(BASIC, (cl && cl.cats) || [], (here && here.cats) || []).filter(q => !q.x),
      subs:newest((cl && cl.subs) || [], (here && here.subs) || []).filter(q => !q.x).sort((x, y) => x.t.localeCompare(y.t))
    };
  }
  U.linked = () => planner().on && in2027();
  function setLink(l){ U.S.link = l ? U.cleanLink(l) : null; U.touch('link'); U.save(true); paint(true); }

  /* ---------- the line under the clock, and today's patrols ---------- */
  let sig = '';
  function paint(force){
    const A = planner(), L = U.S.link || {}, b = $('#goes'); b.hidden = !A.on || U.S.timer.mode !== 'focus';
    if(A.on) $('#goesText').textContent = L.g ? 'General Focus, not counted' : L.k ? `For your task: ${L.x}` : `On your calendar${L.x ? ` as “${L.x}”` : ''}`;
    const day = U.dayKey(), R = Object.values(U.S.log).filter(e => e.seg.length && U.dayKey(e.seg[e.seg.length-1] - 1) === day && U.segMs(e.seg) >= 59500).sort((x, y) => x.seg[0] - y.seg[0]);
    const now = JSON.stringify([A.on, day, R]); if(now === sig && !force) return; sig = now;
    const box = $('#planner'), sum = R.filter(e => !e.g).reduce((m, e) => m + U.segMs(e.seg), 0);
    if(!A.on){ box.innerHTML = `<div><h2>Plan your day too</h2><p>The Magic of America is a daily planner for 2027. Your patrols appear on its calendar by themselves, and finishing all 84 hours here gives you 168 gems there.</p></div><a class="btn btn--gold" href="${home}#today"${out}>Open the planner</a>`; return; }
    box.innerHTML = `<div class="planner__top"><h2>Today’s patrols</h2><a class="btn btn--gold" href="${home}#today"${out}>Open today’s calendar</a></div>
      ${in2027() ? '' : '<p>The Magic of America counts from 1 January 2027. Until then your patrols stay here.</p>'}
      ${R.length ? `<ul>${R.map(e => `<li><div><b>${esc(e.x || (e.g ? 'General Focus' : 'Focus'))}</b><span>${hm(e.seg[0])} to ${hm(e.seg[e.seg.length-1])}, ${dur(e.seg)}</span></div><div class="pick" role="group" aria-label="Where this patrol goes"><button data-round="${e.id}" data-g="0" aria-pressed="${!e.g}">Calendar</button><button data-round="${e.id}" data-g="1" aria-pressed="${e.g}">General</button></div></li>`).join('')}</ul><p>${sum ? `${fmt(sum/6e4)} for your calendar today. ` : ''}General patrols are kept, but add no study or work hours.</p>`
        : '<p>Your first patrol of today will show up here and on your calendar.</p>'}`;
  }
  $('#planner').addEventListener('click', e => { const b = e.target.closest('[data-round]'); if(!b) return; U.editRound(b.dataset.round, { g:b.dataset.g === '1' }); paint(true); const n = $(`[data-round="${b.dataset.round}"][data-g="${b.dataset.g}"]`); if(n) n.focus(); });
  addEventListener('p6-round', e => {
    const r = U.S.log[e.detail]; paint(); if(!r || !U.linked()) return;
    if(r.g) U.toast('General Focus', `${dur(r.seg)} added. It is not on your calendar.`);
    else U.toast('On your calendar', `${hm(r.seg[0])} to ${hm(r.seg[r.seg.length-1])}.`, { label:'Do not count it', fn:() => { U.editRound(r.id, { g:true }); paint(true); } });
  });

  /* ---------- where does this patrol go? ---------- */
  const page = (title, html) => { const box = $('#pageBox'); box.innerHTML = `${U.X}<div class="f__in"><h2 id="pageTitle">${title}</h2>${html}</div>`; U.show('#pageModal', box); return box; };
  function openGoes(){
    const A = planner(), L = U.S.link || {}, open = A.tasks.filter(t => !t.d || t.id === L.k), cs = A.cats.filter(q => q.h);
    const cur = L.g ? 'general' : L.k && open.some(t => t.id === L.k) ? L.k : 'block', clock = m => `${pad(Math.floor(m/60))}:${pad(m % 60)}`;
    const row = (v, t, s) => `<label class="opt"><input type="radio" name="goes" value="${esc(v)}"${cur === v ? ' checked' : ''}><span><b>${esc(t)}</b>${s ? `<small>${esc(s)}</small>` : ''}</span></label>`;
    const box = page('Where does this patrol go?', `${open.length ? `<h3>A task on today’s list</h3>${open.map(t => { const p = A.subs.find(q => q.id === t.p); return row(t.id, t.x, [t.s != null && t.e > t.s ? `${clock(t.s)} to ${clock(t.e)}` : '', p ? p.t : ''].filter(Boolean).join(', ')); }).join('')}` : ''}
      <h3>Without a task</h3>${row('block', 'A focus block on the calendar', 'Counts as study and work hours')}
      <div class="fields" id="goesSub"><label>Name<input type="text" id="goesName" maxlength="120" placeholder="Focus" value="${esc(L.k ? '' : L.x || '')}"></label>
      <label>Category<select id="goesCat">${(cs.length ? cs : BASIC.slice(0, 2)).map(q => `<option value="${esc(q.id)}"${q.id === (L.c || 'study') ? ' selected' : ''}>${esc(q.t)}</option>`).join('')}</select></label>
      ${A.subs.length ? `<label>Course or project<select id="goesSubj"><option value="">None</option>${A.subs.map(q => `<option value="${esc(q.id)}"${q.id === L.p ? ' selected' : ''}>${esc(q.t)}</option>`).join('')}</select></label>` : ''}</div>
      ${row('general', 'General Focus', 'Kept in your 84 hours here, but not counted in the planner. Only for this patrol.')}<button class="btn btn--navy" id="goesSave">Save</button>`);
    const val = () => $('input[name=goes]:checked', box).value, sub = () => { $('#goesSub').hidden = val() !== 'block'; };
    $$('input[name=goes]', box).forEach(r => r.onchange = sub); sub();
    $('#goesSave').onclick = () => {
      const v = val();
      if(v === 'general') setLink({ ...L, k:L.k || '', g:true });
      else if(v === 'block') setLink({ x:$('#goesName').value.trim(), c:$('#goesCat').value, p:$('#goesSubj') ? $('#goesSubj').value : '' });
      else { const t = planner().tasks.find(x => x.id === v); if(t) setLink({ k:t.id, kd:U.dayKey(), x:t.x, c:t.c, p:t.p }); }
      U.hideAll();
    };
  }
  $('#goes').onclick = openGoes;

  /* ---------- "Focus" was pressed on a task in the planner ---------- */
  async function ask(){
    const q = json(ASK); if(!q || !q.at || (q.embed && !embed)) return; U.put(ASK, null); if(Date.now() - q.at > 12e4) return;
    U.hideAll(); if(document.body.dataset.view !== 'duty') U.go('duty');
    const L = U.S.link || {}, t = U.S.timer;
    if(t.mode === 'focus' && U.elapsed() > 6e4 && L.k !== q.k){ if(!(await U.ask(`Use this patrol for “${q.x}”?`, `You have already focused ${fmt(U.elapsed()/6e4)}. The whole patrol will be saved under the new task.`, 'switch', 'keep it as it is'))) return; }
    else if(t.mode !== 'focus'){ if(t.running && !(await U.ask('End your break?', 'Your next patrol is ready to start.', 'end the break', 'keep resting'))) return setLink(q); U.setMode('focus'); }
    setLink(q); $('#btnGo').focus();
  }
  /* a task that is ticked or gone does not keep collecting patrols, and a new day starts without yesterday's task */
  function tidy(){
    const L = U.S.link; if(!L || !L.k || (U.S.timer.mode === 'focus' && U.elapsed() > 0)) return;
    const t = planner().tasks.find(x => x.id === L.k); if(L.kd !== U.dayKey() || (t && t.d)) setLink(null);
  }
  addEventListener('storage', e => { if(e.key === ASK && e.newValue) ask(); else if(e.key && (e.key.startsWith(AM) || e.key.startsWith(U.KEY))){ tidy(); paint(); } });
  ['p6-america','p6-save'].forEach(k => addEventListener(k, () => { if(k === 'p6-america') tidy(); paint(); }));
  setInterval(() => { tidy(); paint(); }, 20000);

  /* ---------- account window ---------- */
  const STATE = { loading:'Connecting to your account.', syncing:'Saving to your account.', synced:'Everything is saved to your account.', offline:'There is no connection. Your hours are kept on this device and go out when it is back.', out:'' };
  const line = () => C.state === 'error' ? C.err : STATE[C.state] || '';
  function badge(){
    const b = $('#account'), st = C.state; b.hidden = !C.ready || embed; b.dataset.state = !U.acct ? 'out' : st === 'error' ? 'bad' : st === 'synced' ? 'ok' : 'busy';
    b.setAttribute('aria-label', U.acct ? 'Your account' : 'Sign in'); b.title = U.acct ? U.acct.email : 'Sign in';
    const l = $('#acctState'), er = $('#acctErr'); if(l) l.textContent = line(); if(er && !U.acct && st === 'error') er.textContent = C.err;
    $('#acctRow').hidden = !C.ready; $('#acctOpen').textContent = U.acct ? 'Open your account' : 'Sign in or create an account';
    $('#acctHint').textContent = U.acct ? `${U.acct.email}. ${line()}` : st === 'error' ? C.err : 'The same hours and files on your phone and your computer. One account for this timer and The Magic of America.';
  }
  function openAcct(){
    if(!C.ready) return; U.hideAll();
    if(U.acct) page('Your account', `<p><b>${esc(U.acct.email)}</b></p><p id="acctState" role="status"></p><div class="row"><button class="btn btn--navy" data-acct="sync">Save now</button><button class="btn btn--line" data-acct="out">Sign out</button></div><p class="small">This is also your account in The Magic of America. Signing out here signs you out there too. You can delete the account there.</p><p class="err" id="acctErr" role="alert"></p>`);
    else { C.warm(); page('Sign in', `<p>One account for this timer and The Magic of America. Your hours, files and tasks are then the same on your phone and your computer, and only you can see them.</p><button class="btn btn--navy wide" data-acct="google">Continue with Google</button><p class="small">or use your email</p>
      <form id="acctForm" class="fields"><label>Email<input type="email" id="acctMail" autocomplete="email"></label><label>Password<input type="password" id="acctPass" autocomplete="current-password" minlength="6"></label><p class="err" id="acctErr" role="alert"></p><div class="row"><button class="btn btn--navy">Sign in</button><button class="btn btn--line" type="button" data-acct="new">Create an account</button></div></form><button class="linkbtn" data-acct="reset">I forgot my password</button>`); }
    badge();
  }
  async function act(k){
    const er = $('#acctErr'), B = $$('#pageBox button:not([data-close])'), m = $('#acctMail') && $('#acctMail').value.trim(), p = $('#acctPass') && $('#acctPass').value;
    er.textContent = ''; B.forEach(b => b.disabled = true);
    try {
      if(k === 'google') await C.google(); else if(k === 'in') await C.signIn(m, p); else if(k === 'new') await C.create(m, p); else if(k === 'sync') await C.retry();
      else if(k === 'reset'){ await C.reset(m); er.textContent = 'If that address has an account, an email with a link is on its way. Look in the spam folder too.'; }
      else if(k === 'out' && await C.signOut()){ U.hideAll(); U.toast('Signed out', 'See you next patrol.'); }
    } catch(e){ if(!/popup-closed|cancelled-popup/.test((e && e.code) || '')){ const x = $('#acctErr'); if(x) x.textContent = C.text(e); } } finally { B.forEach(b => b.disabled = false); }
  }
  $('#account').onclick = openAcct; $('#acctOpen').onclick = openAcct;
  $('#pageBox').addEventListener('click', e => { const b = e.target.closest('[data-acct]'); if(b) act(b.dataset.acct); });
  $('#pageBox').addEventListener('submit', e => { e.preventDefault(); act('in'); });
  addEventListener('p6-cloud', badge);
  addEventListener('p6-account', () => { U.afterStateChange(); badge(); paint(true); if(!$('#pageModal').hidden && $('#acctErr')) U.hideAll(); if(U.acct) U.toast('Signed in', U.acct.email); });

  /* The Magic of America shows this page in its Timer tab and may call these */
  window.Precinct60Link = { ready:true, ask, pause:() => U.pause(), resume:() => { U.wake(); U.start(); } };
  tidy(); badge(); paint(true); U.boot(); dispatchEvent(new CustomEvent('p6-ready')); ask();
})();
