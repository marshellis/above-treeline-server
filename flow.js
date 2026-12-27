// What the published game does, played by two pretend skiers: one starts a party, the other types the code, they see each other ski, talk and leave.
// Part of the tests, and played against the live server after every deploy: node flow.js wss://above-treeline-server.fly.dev/
const { player, live, assert } = require('./kit/try');

const look = { c: Array(11).fill('#112233'), pat: 2, hat: 1, hair: 0, size: 1 };
async function flow(url) {
  const a = await player(url), b = await player(url); await a.next((m) => m.type === 'hi'); await b.next((m) => m.type === 'hi');
  a.say({ type: 'make', m: 'copper', look, wx: 3 }); const pa = await a.next((m) => m.type === 'party'); assert.match(pa.code, /^[B-Z]{5}$/); assert.deepEqual(pa.who, []);
  b.say({ type: 'join', code: 'aeiou' }); assert.equal((await b.next((m) => m.type === 'no')).why, 'gone');
  b.say({ type: 'join', code: pa.code.toLowerCase(), look }); const pb = await b.next((m) => m.type === 'party');
  assert.equal(pb.m, 'copper'); assert.equal(pb.wx.i, 3); assert.equal(pb.who[0].id, pa.you); assert.deepEqual(pb.who[0].look, look);
  assert.equal((await a.next((m) => m.type === 'in')).id, pb.you);
  b.say({ type: 's', d: [0, 1.5, 2, 3] }); const s = await a.next((m) => m.type === 's'); assert.equal(s.id, pb.you); assert.deepEqual(s.d, [0, 1.5, 2, 3]);
  a.say({ type: 'say', i: 2 }); assert.equal((await b.next((m) => m.type === 'say')).i, 2);
  a.say({ type: 'wx', i: 0 }); assert.equal((await b.next((m) => m.type === 'wx')).i, 0);
  a.ws.close(); assert.equal((await b.next((m) => m.type === 'out')).id, pa.you); b.ws.close(); await b.closed();
}

module.exports = { flow, look };
if (require.main === module) live(flow);
