(function () {
  const $ = id => document.getElementById(id), M = window.Malom, NS = 'http://www.w3.org/2000/svg';
  const COLOR = ['BLUE', 'AMBER'];
  const cfg = { total: 81, gain: 0, fly: true };
  let G = null;                 // the game: {n, first, s, hist:[{a,ms}], clock:[ms,ms], from, startAt}
  let net = null, me = null;    // online: me = 0 (host) or 1 (guest); one screen: null
  let drag = null, gameNo = 0;
  const peer = { id: null, seen: 0, ready: false };
  const now = () => performance.now();
  const els = (tag, at, parent) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (parent) parent.append(e); return e; };
  const say = t => { $('status').textContent = t; };

  /* ---------- clock settings ---------- */
  function showCfg() {
    $('total').textContent = cfg.total; $('gain').textContent = cfg.gain;
    $('fly').setAttribute('aria-pressed', cfg.fly); $('fly').querySelector('.led').classList.toggle('on', cfg.fly);
    $('flyrule').textContent = cfg.fly ? 'With three pieces left you may jump to any free point.' : 'No jumping, even with three pieces left.';
    for (const b of $('presets').children) b.classList.toggle('on', +b.dataset.t === cfg.total && +b.dataset.g === cfg.gain);
    const locked = me === 1 || (me === 0 && iAmReady);
    document.querySelectorAll('#presets button,[data-step],#fly').forEach(b => b.disabled = locked);
  }
  const valid = c => c && [c.total, c.gain].every(x => Number.isInteger(x) && x % 9 === 0 && x >= 0 && x <= 900) && c.total >= 9 && typeof c.fly === 'boolean';
  function changed() { showCfg(); if (me === 0) send({ t: 'config', cfg }); }
  $('presets').onclick = e => { const d = e.target.dataset; if (!d.t) return; cfg.total = +d.t; cfg.gain = +d.g; changed(); };
  document.querySelectorAll('[data-step]').forEach(b => b.onclick = () => {
    const k = b.dataset.step, lo = k === 'total' ? 9 : 0; cfg[k] = Math.min(k === 'total' ? 900 : 90, Math.max(lo, cfg[k] + +b.dataset.by)); changed();
  });
  $('fly').onclick = () => { cfg.fly = !cfg.fly; changed(); };

  /* ---------- game flow ---------- */
  function begin(first, n, hist) {
    gameNo = n;
    G = { n, first, s: M.create(first, cfg.fly), hist: [], clock: [cfg.total * 1000, cfg.total * 1000], from: 0, startAt: now() + (hist ? 0 : 3000) };
    G.from = G.startAt; drag = null; iAmReady = false; peer.ready = false;
    if (hist) for (const h of hist) record(h.a, h.ms);
    $('setup').hidden = true; $('table').hidden = false; $('verdict').hidden = true;
    draw();
  }
  function record(a, ms) {                       // ms = the mover's own clock after the move
    const p = 's' in a ? a.s : G.s.turn, before = G.s.turn;
    const next = M.apply(G.s, a); if (next === G.s || (next.board.join() === G.s.board.join() && !next.over)) return false;
    G.s = next; G.hist.push({ a, ms }); G.clock[p] = ms;
    if (next.turn !== before) G.from = now();
    return true;
  }
  function left(p) {
    if (!G) return 0; const t = now();
    const runs = !G.s.over && G.s.turn === p && t > G.startAt && !(net && p !== me && !linked());   // freeze them while the link is down
    return G.clock[p] - (runs ? t - Math.max(G.from, G.startAt) : 0);
  }
  function act(a) {
    if (!G || G.s.over || now() < G.startAt) return;
    const p = 's' in a ? a.s : G.s.turn;
    let ms = a.k === 'flag' ? 0 : Math.max(0, left(p));
    if (a.k !== 'flag' && ms <= 0 && G.s.turn === p) return act({ k: 'flag', s: p });
    const after = M.apply(G.s, a);
    if (!after.over && after.turn !== G.s.turn) ms += cfg.gain * 1000;
    const same = after.turn === G.s.turn;
    if (record(a, ms)) { if (same) G.from = now(); if (net) send({ t: 'act', g: G.n, n: G.hist.length - 1, a, ms }); }
    draw();
  }
  const canAct = p => G && !G.s.over && now() >= G.startAt && G.s.turn === p && (me === null || me === p);

  /* ---------- drawing ---------- */
  const svg = $('board'); let layer, ticks = [];
  const TRAY = [-1.55, 7.55], trayY = i => -0.15 + i * 0.79;
  (function base() {
    for (const c of ['groove', 'inlay']) for (const l of M.LINES) els('path', { class: c, d: 'M' + l.map(i => M.XY[i].join(' ')).join('L') }, svg);
    M.XY.forEach(([x, y], i) => { els('circle', { class: 'pt', cx: x, cy: y, r: .14 }, svg); els('text', { class: 'num', x: x + .5, y: y - .27 }, svg).textContent = i + 1; });
    TRAY.forEach(x => { for (let i = 0; i < 9; i++) els('circle', { class: 'slot', cx: x, cy: trayY(i), r: .33 }, svg); });
    layer = els('g', {}, svg);
  })();
  function piece(p, x, y, cls) {
    const g = els('g', { class: `pc p${p} ${cls || ''}`, transform: `translate(${x} ${y})` }, layer), oct = r => Array.from({ length: 8 }, (_, i) => [r * Math.cos((i + .5) * Math.PI / 4), r * Math.sin((i + .5) * Math.PI / 4)].map(v => v.toFixed(3)).join()).join(' ');
    els('polygon', { class: 'body', points: oct(.37) }, g); els('polygon', { class: 'face', points: oct(.26) }, g);
    els('path', { class: 'mark', d: p ? 'M0 -.15L.15 .11L-.15 .11Z' : 'M-.12 -.12L.12 .12M.12 -.12L-.12 .12' }, g);
    return g;
  }
  const whose = p => me === null ? COLOR[p] : p === me ? `YOU, ${COLOR[p]}` : `THEM, ${COLOR[p]}`;
  function draw() {
    if (!G) return; const s = G.s; layer.textContent = '';
    if (s.last) els('circle', { class: 'last', cx: M.XY[s.last.at][0], cy: M.XY[s.last.at][1], r: .47 }, layer);
    for (const p of [0, 1]) for (let i = 0; i < s.hand[p]; i++) {
      const g = piece(p, TRAY[p], trayY(8 - i), canAct(p) ? 'mine' : ''); g.onpointerdown = e => grab(e, p, null, g);
    }
    s.board.forEach((p, i) => { if (p === null) return;
      const foe = s.phase === 'take' && p !== s.turn && canAct(s.turn), g = piece(p, ...M.XY[i], foe ? 'takeable' : canAct(p) ? 'mine' : '');
      g.onpointerdown = e => foe ? act({ k: 'take', at: i }) : grab(e, p, i, g);
    });
    document.querySelectorAll('.clock').forEach(c => c.querySelector('.who').textContent = whose(+c.dataset.p));
    const wait = now() < G.startAt;
    if (s.over) {
      const w = s.over.winner, l = 1 - w;
      say(w === null ? 'DRAW' : `${COLOR[w]} WINS`);
      $('verdict').querySelector('h2').textContent = w === null ? 'DRAW' : me === null ? `${COLOR[w]} WINS` : w === me ? 'YOU WIN' : 'YOU LOSE';
      $('verdict').querySelector('p').textContent = w === null ? s.over.why + '.' : `${s.over.illegal ? 'Illegal move: ' : ''}${COLOR[l]} ${s.over.why}.`;
      $('verdict').hidden = false; $('again').textContent = 'AGAIN'; $('again').disabled = false;
    } else say(wait ? `${COLOR[G.first]} STARTS` : s.phase === 'take' ? `MILL! ${COLOR[s.turn]} TAKES A PIECE` : `${COLOR[s.turn]} ${s.hand[s.turn] ? 'PLACES' : M.canFly(s, s.turn) ? 'MOVES OR JUMPS' : 'MOVES'}`);
    $('resign').disabled = !!s.over || wait;
  }
  function at(e) { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [p.x, p.y]; }
  function grab(e, p, from, g) {
    if (!canAct(p) || drag) return; e.preventDefault();
    drag = { from, g, id: e.pointerId }; g.classList.add('drag'); layer.append(g); svg.setPointerCapture(e.pointerId); slide(e);
  }
  function slide(e) { if (drag && e.pointerId === drag.id) { const [x, y] = at(e); drag.g.setAttribute('transform', `translate(${x} ${y}) scale(1.12)`); } }
  function drop(e) {
    if (!drag || e.pointerId !== drag.id) return; const d = drag, [x, y] = at(e); drag = null;
    const to = M.XY.findIndex(([a, b]) => Math.hypot(a - x, b - y) < .48);
    if (to >= 0 && to !== d.from && e.type !== 'pointercancel') act(d.from === null ? { k: 'place', to } : { k: 'move', from: d.from, to });
    draw();                                       // dropped off the board or back where it was: nothing happened
  }
  svg.onpointermove = slide; svg.onpointerup = drop; svg.onpointercancel = drop;

  let waiting = false, counter = null;
  (function tick() {
    if (G) {
      const w = now() < G.startAt;
      if (w) { counter = counter || els('text', { id: 'count', x: 3, y: 3.65 }, svg); counter.textContent = Math.ceil((G.startAt - now()) / 1000); }
      else if (counter) { counter.remove(); counter = null; }
      if (waiting && !w) draw(); waiting = w;
      document.querySelectorAll('.clock').forEach(c => {
        const p = +c.dataset.p, ms = Math.max(0, left(p)), run = !G.s.over && G.s.turn === p && !w;
        c.querySelector('output').textContent = ms >= 60000 ? `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, 0)}` : (Math.floor(ms / 100) / 10).toFixed(1);
        c.classList.toggle('run', run); c.classList.toggle('low', run && ms < 9000); c.querySelector('.led').classList.toggle('on', run);
      });
      const t = G.s.turn; if (!G.s.over && !w && (me === null || me === t) && left(t) <= 0) { drag = null; act({ k: 'flag', s: t }); }
    }
    requestAnimationFrame(tick);
  })();
  setInterval(() => { const t = G && G.s.turn; if (document.hidden && G && !G.s.over && now() > G.startAt && (me === null || me === t) && left(t) <= 0) act({ k: 'flag', s: t }); }, 250);

  /* ---------- buttons ---------- */
  $('local').onclick = () => { me = null; begin(Math.random() < .5 ? 0 : 1, gameNo + 1); };
  $('resign').onclick = () => act({ k: 'resign', s: me === null ? G.s.turn : me });
  $('back').onclick = () => { if (net) { send({ t: 'back' }); toLobby(); } else { G = null; $('table').hidden = true; $('setup').hidden = false; say('SET THE CLOCK'); showCfg(); } };
  $('again').onclick = () => { if (!net) return begin(1 - G.first, gameNo + 1); setReady(); $('again').textContent = 'WAITING FOR THEM'; $('again').disabled = true; };
  $('copy').onclick = async () => { try { await navigator.clipboard.writeText($('url').value); } catch { $('url').select(); document.execCommand('copy'); } $('copy').textContent = 'COPIED'; setTimeout(() => $('copy').textContent = 'COPY LINK', 1500); };

  /* ---------- online ---------- */
  let iAmReady = false, myId = null;
  const linked = () => peer.id && now() - peer.seen < 7000;
  const send = m => net && net.send({ ...m, id: myId });
  function toLobby() { G = null; iAmReady = peer.ready = false; $('table').hidden = true; $('setup').hidden = false; $('startkeys').hidden = true; $('lobby').hidden = false; lobby(); }
  function lobby() {
    showCfg(); if (!net || G) return; const on = linked();
    $('ready').disabled = !on || iAmReady; $('copyrow').hidden = me !== 0;
    $('lobbytext').textContent = me === 0
      ? (on ? 'The other player is here. Let them read the rules, then press READY.' : 'Send this link to the other player. Keep this page open.')
      : (on ? 'Read the rules, then press READY. The clock starts 3 seconds after you are both ready.' : 'Looking for the other player.');
    $('ready').textContent = iAmReady ? 'WAITING FOR THEM' : peer.ready ? 'READY (THEY ARE)' : 'READY';
    say(on ? 'READY WHEN YOU ARE' : 'WAITING FOR THE OTHER PLAYER');
  }
  function setReady() { iAmReady = true; send({ t: 'ready', g: gameNo }); tryStart(); lobby(); }
  $('ready').onclick = setReady;
  function tryStart() {
    if (me !== 0 || !iAmReady || !peer.ready) return;
    const first = G ? 1 - G.first : crypto.getRandomValues(new Uint8Array(1))[0] % 2;
    send({ t: 'start', g: gameNo + 1, first, cfg }); begin(first, gameNo + 1);
  }
  const history = () => ({ t: 'hist', g: G.n, first: G.first, cfg, list: G.hist });
  function got(m) {
    if (m.id === myId || typeof m.id !== 'string') return;
    if (peer.id && m.id !== peer.id) { if (linked()) { if (m.t === 'hello') send({ t: 'full', to: m.id }); return; } peer.ready = false; }
    if (m.t === 'full') { if (m.to === myId) { say('THIS ROOM ALREADY HAS TWO PLAYERS'); net.close(); net = null; $('lobbytext').textContent = 'This room already has two players. Ask for a new link.'; $('ready').disabled = true; } return; }
    const fresh = !linked(); peer.id = m.id; peer.seen = now();
    if (m.t === 'hello') { if (me === 0) send({ t: 'config', cfg }); if (G) send(history()); }
    if (m.t === 'config' && me === 1 && valid(m.cfg)) { Object.assign(cfg, m.cfg); if (!G) { iAmReady = false; } }
    if (m.t === 'ready' && m.g === gameNo) { peer.ready = true; tryStart(); }
    if (m.t === 'start' && me === 1 && m.g > gameNo && valid(m.cfg)) { Object.assign(cfg, m.cfg); begin(m.first ? 1 : 0, m.g); }
    if (m.t === 'back') { gameNo = Math.max(gameNo, G ? G.n : 0); toLobby(); }
    if (m.t === 'act' && G && m.g === G.n) {
      if (m.n > G.hist.length) send({ t: 'need' });
      else if (m.n === G.hist.length && allowed(m.a)) { record(m.a, Math.min(900000, Math.max(0, +m.ms || 0))); draw(); }
    }
    if (m.t === 'need' && G) send(history());
    if (m.t === 'hist' && Array.isArray(m.list) && m.list.length < 2000 && valid(m.cfg) && (m.g > gameNo || (G && m.g === G.n && m.list.length > G.hist.length))) { Object.assign(cfg, m.cfg); begin(m.first ? 1 : 0, m.g, m.list); }
    if (m.t === 'beat') { if (G && m.g === G.n && m.n > G.hist.length) send({ t: 'need' }); if (m.g > gameNo) send({ t: 'need' }); if (m.ready && !peer.ready && m.g === gameNo && (!G || G.s.over)) { peer.ready = true; tryStart(); } }
    if (fresh && me === 0 && !G) send({ t: 'config', cfg });
    if (!G) lobby();
  }
  function allowed(a) {                          // they may only move their own side
    if (!a || typeof a !== 'object') return false; const pt = x => Number.isInteger(x) && x >= 0 && x < 24, them = 1 - me;
    if (a.k === 'flag' || a.k === 'resign') return a.s === them;
    return G.s.turn === them && (a.k === 'place' ? pt(a.to) : a.k === 'move' ? pt(a.from) && pt(a.to) : a.k === 'take' && pt(a.at));
  }
  setInterval(() => {
    if (!net) return; const on = linked();
    $('netled').className = 'led ' + (on ? 'on' : 'bad'); $('nettext').textContent = on ? 'LINKED' : 'NO LINK';
    if (peer.id && on) send({ t: 'beat', g: gameNo, n: G ? G.hist.length : 0, ready: iAmReady }); else send({ t: 'hello' });
    if (G && !G.s.over) { if (!on) say('THEY LOST THE LINK. THEIR CLOCK IS STOPPED'); else if ($('status').textContent.startsWith('THEY LOST')) draw(); }
    else if (!G) lobby();
  }, 2000);
  async function online(room) {
    say('CONNECTING'); $('startkeys').hidden = true; $('lobby').hidden = false; $('copyrow').hidden = true; $('lobbytext').textContent = 'Connecting.';
    let mine = null; try { mine = JSON.parse(sessionStorage.getItem('nine') || 'null'); } catch {}
    const back = mine && room && mine.room === room;                         // reloaded page: same seat as before
    myId = back ? mine.id : Net.code(12); me = room ? (back ? mine.me : 1) : 0;
    try { net = await Net.open(room, got, up => { if (!up) $('netled').className = 'led bad'; }); }
    catch (e) { me = null; $('startkeys').hidden = false; $('lobby').hidden = true; say('COULD NOT CONNECT. TRY AGAIN'); showCfg(); return; }
    try { sessionStorage.setItem('nine', JSON.stringify({ room: net.room, id: myId, me })); } catch {}
    history_(net.room); $('url').value = location.href; send({ t: 'hello' }); lobby();
  }
  const history_ = r => { try { window.history.replaceState(null, '', '#' + r); } catch { location.hash = r; } };
  $('host').onclick = () => online(null);
  showCfg();
  const room = location.hash.slice(1).toUpperCase(); if (/^[0-2][A-Z2-9]{9}$/.test(room)) online(room);
})();
