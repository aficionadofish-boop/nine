const t = require('node:test'), A = require('node:assert'), M = require('../engine.js');
const play = (s, ...as) => as.reduce((x, a) => M.apply(x, a), s);
const P = to => ({ k: 'place', to }), V = (from, to) => ({ k: 'move', from, to }), T = at => ({ k: 'take', at });
const pos = (a, b, turn = 0, fly = true) => { const s = M.create(turn, fly); s.hand = [0, 0]; a.forEach(i => s.board[i] = 0); b.forEach(i => s.board[i] = 1); return s; };

t('board: 16 mills, 32 edges, every point on two lines, neighbours share a row or column', () => {
  A.equal(M.LINES.length, 16); A.equal(M.ADJ.flat().length, 64);
  for (let i = 0; i < 24; i++) A.equal(M.LINES.filter(l => l.includes(i)).length, 2);
  M.ADJ.forEach((n, i) => n.forEach(j => A.ok(M.XY[i][0] === M.XY[j][0] || M.XY[i][1] === M.XY[j][1])));
});
t('closing a mill lets you take, then the turn passes', () => {
  let s = play(M.create(0), P(0), P(3), P(1), P(5), P(2)); A.equal(s.phase, 'take'); A.equal(s.turn, 0);
  s = M.apply(s, T(3)); A.equal(s.board[3], null); A.equal(s.turn, 1); A.equal(s.over, null);
});
t('illegal moves lose', () => {
  const bad = (s, a, re) => { const r = M.apply(s, a); A.equal(r.over.winner, 1); A.ok(r.over.illegal); A.match(r.over.why, re); };
  bad(play(M.create(0), P(0), P(1)), P(1), /taken/);
  bad(play(M.create(0), P(0), P(5)), V(0, 1), /before placing/);
  bad(play(M.create(0), P(0), P(3), P(1), P(5), P(2)), P(7), /instead of taking/);
  bad(pos([0, 4, 7, 9], [3, 5, 8, 23]), V(0, 23), /taken/);
  bad(pos([0, 4, 7, 9], [3, 5, 8, 22]), V(0, 23), /jumped/);
  bad(pos([0, 4, 7], [3, 5, 8, 22], 0, false), V(0, 23), /next door/);
  const s = pos([0, 1, 14, 15], [3, 4, 5, 22]); bad(M.apply(s, V(14, 2)), T(4), /safe inside a mill/);
});
t('a piece in a mill may be taken when there is nothing else', () => {
  const s = M.apply(pos([0, 1, 14, 15], [3, 4, 5]), V(14, 2)); const r = M.apply(s, T(4));
  A.equal(r.over.winner, 0); A.match(r.over.why, /two pieces/); A.ok(!r.over.illegal);
});
t('three pieces may fly', () => A.equal(M.apply(pos([0, 4, 7], [3, 5, 8, 22]), V(0, 23)).over, null));
t('blocked player loses', () => {            // amber holds the outer corners; blue closes the last exit
  const r = M.apply(pos([1, 9, 14, 19, 4], [0, 2, 21, 23]), V(19, 22));
  A.equal(r.over.winner, 0); A.match(r.over.why, /no move/);
});
t('stray clicks are not moves', () => { const s = M.create(0); A.equal(M.apply(s, T(3)).over, null); A.equal(M.apply(play(s, P(0), P(1)), V(1, 2)).over, null); });
t('flag and resign', () => { A.equal(M.apply(M.create(0), { k: 'flag', s: 0 }).over.winner, 1); A.equal(M.apply(M.create(0), { k: 'resign', s: 1 }).over.winner, 0); });
t('2000 random legal games all end, with no illegal result and at most nine pieces a side', () => {
  let seed = 9; const R = n => (seed = (seed * 16807) % 2147483647) % n, ends = {};
  for (let g = 0; g < 2000; g++) {
    let s = M.create(g % 2, g % 3 > 0), n = 0;
    while (!s.over) {
      A.ok(++n < 3000); const me = s.turn, E = s.board.flatMap((x, i) => x === null ? [i] : []); let L;
      if (s.phase === 'take') L = M.legalTakes(s).map(T);
      else if (s.hand[me]) L = E.map(P);
      else L = s.board.flatMap((x, i) => x !== me ? [] : (M.canFly(s, me) ? E : M.ADJ[i].filter(j => s.board[j] === null)).map(j => V(i, j)));
      A.ok(L.length); s = M.apply(s, L[R(L.length)]); for (const p of [0, 1]) A.ok(M.count(s, p) + s.hand[p] <= 9);
    }
    A.ok(!s.over.illegal); const k = s.over.why; ends[k] = (ends[k] || 0) + 1;
  }
  console.log(ends);
});
