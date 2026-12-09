import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { start } from '../../src/server.js';

let app;
let base;
before(async () => {
  app = await start({ ...process.env, APP_PORT: '0' });
  await app.store.reset();
  base = `http://127.0.0.1:${app.port}`;
});
after(async () => {
  app.server.close();
  await app.store.close();
});

// Registers and logs in a new synthetic user on every call (reset() also empties users); returns the token.
let signIns = 0;
async function signIn() {
  const body = JSON.stringify({ email: `e2e-${++signIns}@example.test`, password: 'kata-sandi-e2e' });
  const json = { method: 'POST', headers: { 'content-type': 'application/json' }, body };
  await fetch(`${base}/users`, json);
  return (await (await fetch(`${base}/sessions`, json)).json()).token;
}
const auth = (token) => ({ authorization: `Bearer ${token}` });

test('a todo created over HTTP is stored and listed', async () => {
  const token = await signIn();
  const res = await fetch(`${base}/todos`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...auth(token) },
    body: JSON.stringify({ title: 'e2e item' }),
  });
  assert.equal(res.status, 201);
  const list = await (await fetch(`${base}/todos`, { headers: auth(token) })).json();
  assert.deepEqual(list.items.map((t) => t.title), ['e2e item']);
});

const patch = (id, body, token) =>
  fetch(`${base}/todos/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json', ...auth(token) }, body });

test('PATCH /todos/:id marks a stored todo as done', async () => {
  await app.store.reset();
  const token = await signIn();
  const created = await (
    await fetch(`${base}/todos`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...auth(token) },
      body: JSON.stringify({ title: 'e2e done item' }),
    })
  ).json();
  const res = await patch(created.id, JSON.stringify({ done: true }), token);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { id: created.id, title: 'e2e done item', done: true });
  const missing = await patch(created.id + 1, JSON.stringify({ done: true }), token);
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { error: { code: 'not_found', message: 'no such todo' } });
});

test('PATCH /todos/abc and /todos/2147483648 give 404 not_found', async () => {
  const token = await signIn();
  for (const id of ['abc', '2147483648']) {
    const res = await patch(id, JSON.stringify({ done: true }), token);
    assert.equal(res.status, 404, id);
    assert.deepEqual(await res.json(), { error: { code: 'not_found', message: 'no such todo' } });
  }
});

test('GET /todos?done= filters stored todos by their done state', async () => {
  await app.store.reset();
  const token = await signIn();
  for (const title of ['e2e open', 'e2e done']) {
    await fetch(`${base}/todos`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...auth(token) },
      body: JSON.stringify({ title }),
    });
  }
  await patch(2, JSON.stringify({ done: true }), token);
  const get = async (q) => (await fetch(`${base}/todos${q}`, { headers: auth(token) })).json();
  assert.deepEqual(await get('?done=true'), { items: [{ id: 2, title: 'e2e done', done: true }] });
  assert.deepEqual(await get('?done=false'), { items: [{ id: 1, title: 'e2e open', done: false }] });
  assert.deepEqual((await get('')).items.map((t) => t.id), [1, 2]);
});

test('a todo row without an owner is listed for no user and PATCH on it gives 404', async () => {
  await app.store.reset();
  const legacy = await app.store.create('e2e ownerless');
  for (const token of [await signIn(), await signIn()]) {
    const list = await (await fetch(`${base}/todos`, { headers: auth(token) })).json();
    assert.deepEqual(list, { items: [] });
    const res = await patch(legacy.id, '{"done":true}', token);
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { error: { code: 'not_found', message: 'no such todo' } });
  }
  assert.deepEqual(await app.store.list(), [{ id: legacy.id, title: 'e2e ownerless', done: false }]);
});
