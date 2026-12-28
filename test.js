// node --test test.js
const { test } = require('node:test');
const { standardTests, start, player, assert } = require('./kit/try');
const { flow, look } = require('./flow');

standardTests({ room: 'above-treeline', guest: /^Skier \d{3}$/, flow, tooBig: 5000, hello: async (p) => (await p.next((m) => m.type === 'hi')).name });
const party = async (s) => { const p = await player(s.url); p.say({ type: 'make', m: 'abasin', look }); p.code5 = (await p.next((m) => m.type === 'party')).code; return p; };
const join = async (s, code) => { const p = await player(s.url); p.say({ type: 'join', code, look }); p.in = await p.next((m) => m.type === 'party' || m.type === 'no'); return p; };

test('eight fit, the ninth is told it is full, and parties do not mix', async () => {
  const s = await start(); try {
    const a = await party(s), other = await party(s); for (let i = 0; i < 7; i++) assert.equal((await join(s, a.code5)).in.who.length, i + 1);
    assert.equal((await join(s, a.code5)).in.why, 'full'); a.say({ type: 'say', i: 1 }); await new Promise((r) => setTimeout(r, 150)); assert.ok(!other.got.some((m) => m.type === 'say'));
  } finally { s.stop(); } });
test('only numbers get through: no words, no odd places, no odd clothes', async () => {
  const s = await start(); try {
    const a = await party(s), b = await join(s, a.code5); for (const m of [{ type: 'say', i: 'you are silly' }, { type: 'say', text: 'hi' }, { type: 'say', i: 64 }, { type: 's', d: ['x'] }, { type: 's', d: [1e9] }, { type: 's', d: [null] }, { type: 's', d: Array(25).fill(1) }, { type: 'wx', i: 'snow' }]) b.say(m);
    b.say({ type: 'look', look: { c: ['red', 'url(x)', '#abcdef'], pat: 'x', hat: 1, note: 'hello' } }); const l = await a.next((m) => m.type === 'look'); assert.deepEqual(l.look, { c: ['#888888', '#888888', '#abcdef'], hat: 1 });
    assert.ok(!a.got.some((m) => ['say', 's', 'wx'].includes(m.type)));
  } finally { s.stop(); } });
test('guessing codes ends after eight', async () => { const s = await start(); try { const p = await player(s.url); for (let i = 0; i < 8; i++) p.say({ type: 'join', code: 'ZZZZ' + 'BCDFGHJK'[i] }); assert.equal(await p.closed(), 4009); } finally { s.stop(); } });
test('an empty party waits for a lost player, then goes', async () => {
  const s = await start({ EMPTY_MS: '400' }); try {
    const a = await party(s); a.ws.close(); await a.closed(); await new Promise((r) => setTimeout(r, 100)); const b = await join(s, a.code5); assert.equal(b.in.type, 'party'); b.ws.close(); await b.closed(); await new Promise((r) => setTimeout(r, 700)); assert.equal((await join(s, a.code5)).in.why, 'gone');
  } finally { s.stop(); } });
test('every mountain can have a party, and nowhere else', async () => { const s = await start(); try {
  for (const m of ['abasin', 'copper', 'breck', 'keystone', 'vail', 'beaver']) { const p = await player(s.url); p.say({ type: 'make', m, look }); assert.equal((await p.next((q) => q.type === 'party')).m, m); }
  const p = await player(s.url); p.say({ type: 'make', m: 'the moon', look }); await new Promise((r) => setTimeout(r, 150)); assert.ok(!p.got.some((q) => q.type === 'party'));
} finally { s.stop(); } });
