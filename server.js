// Ski parties for Above Treeline. A party is up to eight friends who typed the same code. This server only passes on where each
// skier is, what they wear, which ready-made line they said (a number, never words) and the weather. Nothing is kept.
const http = require('http');
const { randomInt } = require('crypto');
const { WebSocketServer } = require('ws');
const { identify, watchPass } = require('./kit/pass');
const { health, queryOf, send, protect, listen } = require('./kit/server');

const ROOM = 'above-treeline', MOST = 8, LINES = 64, STATE = 24;
const EMPTY_MS = Number(process.env.EMPTY_MS) || 90000;     // an empty party waits this long, for somebody whose wifi blinked
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';                      // no vowels, so a code never spells a word
const MOUNTAINS = ['abasin', 'copper', 'breck', 'keystone', 'vail', 'beaver'];   // the ids in the game's mountains.js
const parties = new Map();                                    // code -> { code, m, wx: { i, at }, all: Map(id -> player) }
let ids = 0;

const server = http.createServer((req, res) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(health(wss.clients.size, { parties: parties.size }))); });
const wss = new WebSocketServer({ server, maxPayload: 4096 });
protect(wss, { max: Number(process.env.MAX) || undefined });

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
const card = (q) => ({ id: q.id, name: q.name, look: q.look });

wss.on('connection', (ws, req) => {
  const who = identify(queryOf(req).get('pass'), process.env, undefined, { room: ROOM });
  if (!who) return ws.close(4001, 'pass required');
  const watch = watchPass(ws, who, { room: ROOM, secret: process.env.GAME_PASS_SECRET });
  const me = { ws, id: ++ids, name: who.verified ? who.name : 'Skier ' + randomInt(100, 1000), look: null }; let party = null, wrong = 0;

  function enter(p) {
    party = p; clearTimeout(p.empty); p.all.set(me.id, me);
    send(ws, { type: 'party', code: p.code, m: p.m, you: me.id, wx: { i: p.wx.i, t: (Date.now() - p.wx.at) / 1000 }, who: [...p.all.values()].filter((q) => q !== me).map(card) });
    tell(p, { type: 'in', ...card(me) }, me);
  }
  function leave() {
    if (!party) return; const p = party; party = null; p.all.delete(me.id); tell(p, { type: 'out', id: me.id });
    if (!p.all.size) { p.empty = setTimeout(() => parties.delete(p.code), EMPTY_MS); p.empty.unref(); }
  }
  ws.on('close', leave);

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
    if (!party) return;
    if (m.type === 's') { if (Array.isArray(m.d) && m.d.length <= STATE && m.d.every((v) => typeof v === 'number' && Math.abs(v) < 1e5)) tell(party, { type: 's', id: me.id, d: m.d }, me); }
    else if (m.type === 'say') { if (num(m.i, 0, LINES - 1)) tell(party, { type: 'say', id: me.id, i: m.i }, me); }
    else if (m.type === 'look') { me.look = dressed(m.look); tell(party, { type: 'look', id: me.id, look: me.look }, me); }
    else if (m.type === 'wx') { if (num(m.i, 0, 9)) { party.wx = { i: m.i, at: Date.now() }; tell(party, { type: 'wx', i: m.i, t: 0 }, me); } }
    else if (m.type === 'leave') { leave(); send(ws, { type: 'left' }); }
  });
  send(ws, { type: 'hi', name: me.name });
});
server.listen(process.env.PORT || 8080);
