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
  for (const m of ['abasin', 'copper', 'breck', 'keystone', 'vail', 'beaver', 'park', 'jackson', 'zermatt', 'valdisere', 'stanton']) { const p = await player(s.url); p.say({ type: 'make', m, look }); assert.equal((await p.next((q) => q.type === 'party')).m, m); }
  const p = await player(s.url); p.say({ type: 'make', m: 'the moon', look }); await new Promise((r) => setTimeout(r, 150)); assert.ok(!p.got.some((q) => q.type === 'party'));
} finally { s.stop(); } });

// ---- friends
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), of = (p, type) => p.got.filter((m) => m.type === type);
const here = async (s, f, m = 'vail') => { const p = await player(s.url); p.say({ type: 'here', m, f }); return p; };
async function friends(s, a, b) { const ia = b.in.who.find((w) => w.id === a.you).id; a.say({ type: 'ask', id: b.in.you }); await b.next((m) => m.type === 'ask'); b.say({ type: 'ask', id: ia }); return [(await a.next((m) => m.type === 'new')).k, (await b.next((m) => m.type === 'new')).k]; }
const pair = async (s) => { const a = await player(s.url); a.say({ type: 'make', m: 'abasin', look }); const i = await a.next((m) => m.type === 'party'); a.code5 = i.code; a.you = i.you; const b = await join(s, a.code5), [ka, kb] = await friends(s, a, b); return { a, b, ka, kb }; };
test('one asking is not friends: nobody gets a key until the other says yes too', async () => { const s = await start(); try {
  const a = await party(s), b = await join(s, a.code5), c = await join(s, a.code5), other = await party(s); for (let i = 0; i < 5; i++) a.say({ type: 'ask', id: b.in.you }); a.say({ type: 'ask', id: 9999 }); a.say({ type: 'ask', id: a.got.find((m) => m.type === 'party').you }); other.say({ type: 'ask', id: b.in.you }); await wait(200);
  assert.equal(of(b, 'ask').length, 1, 'asked once, however often they press, and only from the same party'); for (const p of [a, b, c, other]) assert.equal(of(p, 'new').length, 0); assert.equal(of(c, 'ask').length, 0);
} finally { s.stop(); } });
test('friends see each other come, ski and go; and join with no code, from another party too', async () => { const s = await start(); try {
  const { a, b, ka, kb } = await pair(s); b.ws.close(); await a.next((m) => m.type === 'pal' && m.off);
  const b2 = await here(s, [kb]); let p = await b2.next((m) => m.type === 'pal'); assert.deepEqual([p.k, p.m, p.p], [kb, 'abasin', 1]); p = await a.next((m) => m.type === 'pal' && !m.off && m.p === 0); assert.deepEqual([p.k, p.m], [ka, 'vail']);
  b2.say({ type: 'make', m: 'vail', look }); await b2.next((m) => m.type === 'party'); p = await a.next((m) => m.type === 'pal' && m.p === 1 && m.m === 'vail'); b2.say({ type: 'with', k: kb, look }); assert.equal((await b2.next((m) => m.type === 'party')).code, a.code5);
  await a.next((m) => m.type === 'in' && m.id === p.id); await a.next((m) => m.type === 'pal' && m.p === 2 && m.id === p.id); b2.say({ type: 'with', k: kb }); p = await b2.next((m) => m.type === 'no'); assert.deepEqual([p.why, p.still], ['here', true]);
} finally { s.stop(); } });
test('only the other half of the key is a friend: no half, the same half, a made-up key or one key too many get nothing', async () => { const s = await start(); try {
  const { a, b, ka, kb } = await pair(s); b.ws.close(); await b.closed(); const bad = [ka, kb.slice(0, 32), kb.slice(0, 32) + '2', kb.toUpperCase() + '!', 'f'.repeat(32) + '1', 7, null, {}]; const x = await here(s, bad); for (const k of [...bad, kb]) { x.say({ type: 'with', k, look }); }
  await wait(200); assert.equal(of(x, 'party').length, 0); assert.equal(of(x, 'pal').length, 0); assert.ok(of(x, 'no').every((m) => m.why === 'left')); assert.equal(of(a, 'in').length, 1);
  const many = Array.from({ length: 50 }, (_, i) => i.toString(16).padStart(32, '0') + '0'), y = await here(s, [...many, kb]); await wait(150); assert.equal(of(y, 'pal').length, 0, 'fifty, not fifty-one'); y.say({ type: 'here', f: [kb] }); await wait(100); assert.equal(of(y, 'pal').length, 0, 'keys are shown once');
} finally { s.stop(); } });
test('a full party stays full for friends, and they are told', async () => { const s = await start(); try {
  const { a, b, kb } = await pair(s); b.ws.close(); await a.next((m) => m.type === 'out'); for (let i = 0; i < 7; i++) await join(s, a.code5); const c = await here(s, [kb]); assert.equal((await c.next((m) => m.type === 'pal')).p, 8); c.say({ type: 'with', k: kb, look }); const no = await c.next((m) => m.type === 'no'); assert.deepEqual([no.why, no.still], ['full', false]);
} finally { s.stop(); } });
test('a call reaches only that friend, not again and again', async () => { const s = await start({ CALL_MS: '300' }); try {
  const { a, b, ka, kb } = await pair(s), z = await party(s); b.say({ type: 'call', k: kb }); b.say({ type: 'leave' }); await b.next((m) => m.type === 'left'); b.say({ type: 'call', k: kb }); for (let i = 0; i < 4; i++) a.say({ type: 'call', k: ka }); z.say({ type: 'call', k: ka }); await wait(200);
  assert.deepEqual(of(b, 'call'), [{ type: 'call', k: kb }]); assert.equal(of(a, 'call').length, 0, 'not from the same party, nor from outside one'); await wait(200); a.say({ type: 'call', k: ka }); await wait(100); assert.equal(of(b, 'call').length, 2);
} finally { s.stop(); } });
test('not friends any more: they cannot see you or join you, and can be friends again', async () => { const s = await start(); try {
  const { a, b, ka, kb } = await pair(s); b.say({ type: 'leave' }); await b.next((m) => m.type === 'left'); a.say({ type: 'unpal', k: ka }); await b.next((m) => m.type === 'pal' && m.off); b.say({ type: 'with', k: kb, look }); assert.equal((await b.next((m) => m.type === 'no')).why, 'left');
  b.say({ type: 'join', code: a.code5, look }); b.in = await b.next((m) => m.type === 'party'); const [k2] = await friends(s, a, b); assert.notEqual(k2.slice(0, 32), ka.slice(0, 32));
} finally { s.stop(); } });
test('waiting for friends is not playing, so a deploy need not wait; a party is', async () => { const s = await start(); try {
  const p = await here(s, []); await wait(100); assert.equal((await s.health()).players, 0); p.say({ type: 'make', m: 'vail', look }); await p.next((m) => m.type === 'party'); assert.equal((await s.health()).players, 1); p.say({ type: 'leave' }); await p.next((m) => m.type === 'left'); assert.equal((await s.health()).players, 0);
} finally { s.stop(); } });
