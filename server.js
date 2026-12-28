// Ski parties for Above Treeline. A party is up to eight friends who typed the same code. This server only passes on where each
// skier is, what they wear, which ready-made line they said (a number, never words) and the weather. Nothing is kept.
// Friends: when two people in a party both say yes, each gets one half (0 or 1) of the same random key, kept in their own game save. A page
// shows its keys when it connects; two open pages with the two halves of one key are friends who are here now. The server has no list of anybody.
const http = require('http');
const { randomInt, randomBytes } = require('crypto');
const { WebSocketServer } = require('ws');
const { identify, watchPass } = require('./kit/pass');
const { health, queryOf, send, protect, listen } = require('./kit/server');

const ROOM = 'above-treeline', MOST = 8, LINES = 64, STATE = 24, PALS = 50, KEY = /^[0-9a-f]{32}[01]$/;
const CALL_MS = Number(process.env.CALL_MS) || 8000;         // asking the same friend to come along again takes this long
const EMPTY_MS = Number(process.env.EMPTY_MS) || 90000;     // an empty party waits this long, for somebody whose wifi blinked
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';                      // no vowels, so a code never spells a word
const MOUNTAINS = ['abasin', 'copper', 'breck', 'keystone', 'vail', 'beaver', 'park', 'jackson', 'zermatt', 'valdisere', 'stanton'];   // the ids in the game's mountains.js
const parties = new Map();                                    // code -> { code, m, wx: { i, at }, all: Map(id -> player) }
const pairs = new Map();                                      // key without its half -> Set(player): who is here with it
let ids = 0;

const server = http.createServer((req, res) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(health(playing(), { parties: parties.size }))); });
const wss = new WebSocketServer({ server, maxPayload: 4096 });
protect(wss, { max: Number(process.env.MAX) || undefined });

// Somebody who only waits for friends to come does not count as playing: a deploy may go ahead, and their page dials again by itself.
const playing = () => { let n = 0; for (const ws of wss.clients) if (!ws.waits) n++; return n; };
const num = (v, a, b) => typeof v === 'number' && v >= a && v <= b && Number.isInteger(v);
// A look is eleven colours and a few numbers; anything else falls away. The game checks it again before wearing it.
function dressed(l) {
  if (!l || typeof l !== 'object' || !Array.isArray(l.c)) return null;
  const c = l.c.slice(0, 11).map((q) => (typeof q === 'string' && /^#[0-9a-f]{6}$/i.test(q) ? q : '#888888')), o = { c };
  for (const k of ['pat', 'hat', 'hair', 'size']) if (typeof l[k] === 'number' && l[k] >= 0 && l[k] <= 9) o[k] = l[k];
  return o;
}
function newCode() { for (;;) { let c = ''; for (let i = 0; i < 5; i++) c += LETTERS[randomInt(LETTERS.length)]; if (!parties.has(c)) return c; } }
const tell = (p, msg, but) => { const text = JSON.stringify(msg); for (const q of p.all.values()) if (q !== but) send(q.ws, text); };
// The friend at the other end of a key, if their page is open. With two pages open, the one that is in a party.
function friend(me, k) { const b = k.slice(0, 32); if (me.keys.get(b) !== k[32]) return null; let best = null; for (const q of pairs.get(b) || []) if (q !== me && q.keys.get(b) !== k[32] && (!best || q.party && !best.party)) best = q; return best; }
const seen = (me, b) => { const k = b + me.keys.get(b), q = friend(me, k); send(me.ws, q ? { type: 'pal', k, id: q.id, name: q.name, m: q.party ? q.party.m : q.m, p: q.party ? q.party.all.size : 0 } : { type: 'pal', k, off: true }); };
const news = (me) => { for (const [b, half] of me.keys) for (const q of pairs.get(b) || []) if (q.keys.get(b) !== half) seen(q, b); };
const hold = (me, k) => { const b = k.slice(0, 32); me.keys.set(b, k[32]); if (!pairs.has(b)) pairs.set(b, new Set()); pairs.get(b).add(me); };
function letGo(me, b) { const all = pairs.get(b), half = me.keys.get(b); me.keys.delete(b); if (!all) return; all.delete(me); if (!all.size) pairs.delete(b); for (const q of all) if (q.keys.get(b) !== half) seen(q, b); }
const card = (q) => ({ id: q.id, name: q.name, look: q.look });

wss.on('connection', (ws, req) => {
  const who = identify(queryOf(req).get('pass'), process.env, undefined, { room: ROOM });
  if (!who) return ws.close(4001, 'pass required');
  const watch = watchPass(ws, who, { room: ROOM, secret: process.env.GAME_PASS_SECRET });
  const me = { ws, id: ++ids, name: who.verified ? who.name : 'Skier ' + randomInt(100, 1000), look: null, m: null, party: null, keys: new Map(), asked: new Set(), called: new Map() }; let party = null, wrong = 0, shown = false;

  function enter(p) {
    party = me.party = p; ws.waits = false; clearTimeout(p.empty); p.all.set(me.id, me);
    send(ws, { type: 'party', code: p.code, m: p.m, you: me.id, wx: { i: p.wx.i, t: (Date.now() - p.wx.at) / 1000 }, who: [...p.all.values()].filter((q) => q !== me).map(card) });
    tell(p, { type: 'in', ...card(me) }, me); for (const q of p.all.values()) news(q);
  }
  function leave() {
    if (!party) return; const p = party; party = me.party = null; ws.waits = shown; p.all.delete(me.id); tell(p, { type: 'out', id: me.id }); news(me); for (const q of p.all.values()) news(q);
    if (!p.all.size) { p.empty = setTimeout(() => parties.delete(p.code), EMPTY_MS); p.empty.unref(); }
  }
  ws.on('close', () => { for (const b of [...me.keys.keys()]) letGo(me, b); leave(); });

  listen(ws, { perSec: 200 }, (m) => {
    if (m.type === 'renew') return watch.renew(m.pass);
    if (m.type === 'make' && !party) {
      if (!MOUNTAINS.includes(m.m)) return; me.look = dressed(m.look); const p = { code: newCode(), m: m.m, wx: { i: num(m.wx, 0, 9) ? m.wx : 0, at: Date.now() }, all: new Map() }; parties.set(p.code, p); return enter(p);
    }
    if (m.type === 'join' && !party) {
      const p = parties.get(String(m.code).toUpperCase().slice(0, 8));
      if (!p) { send(ws, { type: 'no', why: 'gone' }); if (++wrong >= 8) ws.close(4009, 'too many wrong codes'); return; }
      if (p.all.size >= MOST) return send(ws, { type: 'no', why: 'full' });
      me.look = dressed(m.look); return enter(p);
    }
    if (m.type === 'here' && !shown && Array.isArray(m.f)) {   // once per connection
      shown = true; ws.waits = !party; me.m = MOUNTAINS.includes(m.m) ? m.m : null; for (const k of m.f.slice(0, PALS)) if (typeof k === 'string' && KEY.test(k)) hold(me, k);
      for (const b of me.keys.keys()) if (friend(me, b + me.keys.get(b))) seen(me, b); return news(me);
    }
    if (m.type === 'unpal' && typeof m.k === 'string' && me.keys.get(m.k.slice(0, 32)) === m.k[32]) return letGo(me, m.k.slice(0, 32));
    if (m.type === 'with' && typeof m.k === 'string') {        // into a friend's party, no code
      const q = friend(me, m.k), p = q && q.party, why = !p ? 'left' : p === party ? 'here' : p.all.size >= MOST ? 'full' : null;
      if (why) return send(ws, { type: 'no', why, still: !!party }); leave(); me.look = dressed(m.look); return enter(p);
    }
    if (!party) return;
    if (m.type === 'call' && typeof m.k === 'string') { const q = friend(me, m.k), t = Date.now(); if (q && q.party !== party && !(t - me.called.get(m.k) < CALL_MS)) { me.called.set(m.k, t); send(q.ws, { type: 'call', k: m.k.slice(0, 32) + q.keys.get(m.k.slice(0, 32)) }); } return; }
    if (m.type === 'ask') {                                    // be friends? The second of the two to ask says yes
      const q = party.all.get(m.id); if (!q || q === me || me.asked.has(q.id)) return; if ([...me.keys].some(([b, half]) => q.keys.has(b) && q.keys.get(b) !== half)) return;
      if (!q.asked.has(me.id)) { me.asked.add(q.id); return send(q.ws, { type: 'ask', id: me.id }); }
      if (me.keys.size >= PALS || q.keys.size >= PALS) { for (const x of [me, q]) send(x.ws, { type: 'many' }); return; }
      q.asked.delete(me.id); const b = randomBytes(16).toString('hex'); hold(me, b + '0'); hold(q, b + '1'); send(ws, { type: 'new', k: b + '0', id: q.id, name: q.name }); send(q.ws, { type: 'new', k: b + '1', id: me.id, name: me.name }); seen(me, b); return seen(q, b);
    }
    if (m.type === 's') { if (Array.isArray(m.d) && m.d.length <= STATE && m.d.every((v) => typeof v === 'number' && Math.abs(v) < 1e5)) tell(party, { type: 's', id: me.id, d: m.d }, me); }
    else if (m.type === 'say') { if (num(m.i, 0, LINES - 1)) tell(party, { type: 'say', id: me.id, i: m.i }, me); }
    else if (m.type === 'look') { me.look = dressed(m.look); tell(party, { type: 'look', id: me.id, look: me.look }, me); }
    else if (m.type === 'wx') { if (num(m.i, 0, 9)) { party.wx = { i: m.i, at: Date.now() }; tell(party, { type: 'wx', i: m.i, t: 0 }, me); } }
    else if (m.type === 'leave') { leave(); send(ws, { type: 'left' }); }
  });
  send(ws, { type: 'hi', name: me.name });
});
server.listen(process.env.PORT || 8080);
