/* Nine Men's Morris (malom). Any move can be attempted; an illegal one loses the game. No DOM in here. */
(function (root) {
  const XY = [[0,0],[3,0],[6,0],[1,1],[3,1],[5,1],[2,2],[3,2],[4,2],[0,3],[1,3],[2,3],
              [4,3],[5,3],[6,3],[2,4],[3,4],[4,4],[1,5],[3,5],[5,5],[0,6],[3,6],[6,6]];
  const LINES = [[0,1,2],[3,4,5],[6,7,8],[9,10,11],[12,13,14],[15,16,17],[18,19,20],[21,22,23],
                 [0,9,21],[3,10,18],[6,11,15],[1,4,7],[16,19,22],[8,12,17],[5,13,20],[2,14,23]];
  const ADJ = XY.map(() => []);
  for (const [a, b, c] of LINES) { ADJ[a].push(b); ADJ[b].push(a, c); ADJ[c].push(b); }
  const QUIET_LIMIT = 54;                       // 27 turns each without a capture = draw

  const create = (first, fly) => ({ board: Array(24).fill(null), hand: [9, 9], turn: first, phase: 'act',
                                    fly: fly !== false, quiet: 0, last: null, over: null });
  const count = (s, p) => s.board.filter(x => x === p).length;
  const inMill = (b, at) => b[at] !== null && LINES.some(l => l.includes(at) && l.every(i => b[i] === b[at]));
  const canFly = (s, p) => s.fly && s.hand[p] === 0 && count(s, p) === 3;

  function canMove(s, p) {
    if (s.hand[p] > 0 || canFly(s, p)) return true;
    return s.board.some((x, i) => x === p && ADJ[i].some(j => s.board[j] === null));
  }
  function legalTakes(s) {
    const foe = 1 - s.turn, all = s.board.flatMap((x, i) => x === foe ? [i] : []);
    const loose = all.filter(i => !inMill(s.board, i));
    return loose.length ? loose : all;
  }
  function lose(s, p, why, illegal) { s.over = { winner: 1 - p, why, illegal: !!illegal }; return s; }

  function apply(s0, a) {
    const s = { ...s0, board: s0.board.slice(), hand: s0.hand.slice() };
    const me = s.turn, foe = 1 - me, b = s.board;
    if (s.over) return s;
    if (a.k === 'flag') return lose(s, a.s, 'ran out of time');
    if (a.k === 'resign') return lose(s, a.s, 'gave up');

    if (a.k === 'take') {
      if (s.phase !== 'take' || b[a.at] !== foe) return s;            // a stray click, not a move
      if (!legalTakes(s).includes(a.at)) return lose(s, me, 'took a piece that was safe inside a mill', true);
      b[a.at] = null; s.quiet = 0; s.last = { at: a.at, k: 'take' };
      if (count(s, foe) + s.hand[foe] < 3) return lose(s, foe, 'has only two pieces left');
      return pass(s);
    }
    if (s.phase === 'take') return lose(s, me, 'closed a mill and moved again instead of taking a piece', true);
    if (a.k === 'place') {
      if (s.hand[me] < 1) return s;
      if (b[a.to] !== null) return lose(s, me, 'put a piece on a point that was taken', true);
      b[a.to] = me; s.hand[me]--;
    } else if (a.k === 'move') {
      if (b[a.from] !== me || a.from === a.to) return s;
      if (s.hand[me] > 0) return lose(s, me, 'moved a piece before placing all nine', true);
      if (b[a.to] !== null) return lose(s, me, 'moved onto a point that was taken', true);
      if (!ADJ[a.from].includes(a.to) && !canFly(s, me))
        return lose(s, me, s.fly ? 'jumped with more than three pieces left' : 'moved to a point that is not next door', true);
      b[a.from] = null; b[a.to] = me;
    } else return s;
    s.last = { at: a.to, from: a.from, k: a.k };
    if (s.hand[0] + s.hand[1] === 0) s.quiet++;
    if (inMill(b, a.to)) { s.phase = 'take'; return s; }
    return pass(s);
  }
  function pass(s) {
    s.phase = 'act'; s.turn = 1 - s.turn;
    if (!canMove(s, s.turn)) return lose(s, s.turn, 'has no move left');
    if (s.quiet >= QUIET_LIMIT) s.over = { winner: null, why: '27 turns each without a capture' };
    return s;
  }
  const api = { XY, LINES, ADJ, create, apply, inMill, legalTakes, canFly, canMove, count };
  if (typeof module !== 'undefined') module.exports = api; else root.Malom = api;
})(this);
