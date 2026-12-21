const test = require('node:test');
const assert = require('node:assert/strict');
const c = require('../dist/cjs/contract/index.js');

test('environment tiers cover every spelling the apps use', () => {
  for (const raw of ['prd', 'prd59', 'prod', 'production', 'PRODUCTION']) assert.equal(c.environmentTier(raw), 'prod');
  assert.equal(c.environmentTier('development'), 'dev');
  assert.equal(c.environmentTier('stg'), 'stg');
  assert.equal(c.environmentTier('weird'), 'other');
  assert.equal(c.userMonitorEnvironment('production'), 'prd');
  assert.equal(c.userMonitorEnvironment('prd59'), 'prd59');
  assert.equal(c.userMonitorEnvironment('weird'), undefined);
});

test('templates strip ids, so repeats group together', () => {
  const a = c.templateFromMessage('Chatroom 6650f1c2a9b4e1d2c3f4a5b6 not found for user dana@example.org after 3 tries');
  const b = c.templateFromMessage('Chatroom 7750f1c2a9b4e1d2c3f4a5b7 not found for user omer@example.org after 12 tries');
  assert.equal(a, b);
  assert.equal(a, 'Chatroom {id} not found for user {email} after {n} tries');
  assert.equal(c.templateFromMessage('GET https://x.internal/api/a?b=1 failed: "boom"'), 'GET {url} failed: "{text}"');
  assert.equal(c.templateFromMessage('Request 3f2a9c1e-0b7d-4c55-9a11-2b3c4d5e6f70 timed out'), 'Request {uuid} timed out');
});

test('fill and fingerprint are stable', () => {
  assert.equal(c.fillTemplate('Chatroom {chatroomId} has {count} gaps {missing}', { chatroomId: 'r1', count: 2 }), 'Chatroom r1 has 2 gaps {missing}');
  const parts = { project: 'smalltalk', component: 'server', messageTemplate: 'x {n}' };
  assert.equal(c.errorFingerprint(parts), c.errorFingerprint({ ...parts }));
  assert.notEqual(c.errorFingerprint(parts), c.errorFingerprint({ ...parts, component: 'alert' }));
  assert.match(c.errorFingerprint(parts), /^[0-9a-f]{16}$/);
});

test('messageText handles RedBook object messages', () => {
  assert.equal(c.messageText({ status: 500 }), '{"status":500}');
  assert.equal(c.messageText(new Error('x')), 'x');
});
