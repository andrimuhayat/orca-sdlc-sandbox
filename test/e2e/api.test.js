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

test('a todo created over HTTP is stored and listed', async () => {
  const res = await fetch(`${base}/todos`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'e2e item' }),
  });
  assert.equal(res.status, 201);
  const list = await (await fetch(`${base}/todos`)).json();
  assert.deepEqual(list.items.map((t) => t.title), ['e2e item']);
});

const patch = (id, body) =>
  fetch(`${base}/todos/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body });

test('PATCH /todos/:id marks a stored todo as done', async () => {
  await app.store.reset();
  const created = await (
    await fetch(`${base}/todos`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'e2e done item' }),
    })
  ).json();
  const res = await patch(created.id, JSON.stringify({ done: true }));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { id: created.id, title: 'e2e done item', done: true });
  const missing = await patch(created.id + 1, JSON.stringify({ done: true }));
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { error: { code: 'not_found', message: 'no such todo' } });
});

test('PATCH /todos/abc and /todos/2147483648 give 404 not_found', async () => {
  for (const id of ['abc', '2147483648']) {
    const res = await patch(id, JSON.stringify({ done: true }));
    assert.equal(res.status, 404, id);
    assert.deepEqual(await res.json(), { error: { code: 'not_found', message: 'no such todo' } });
  }
});

test('GET /todos?done= filters stored todos by their done state', async () => {
  await app.store.reset();
  for (const title of ['e2e open', 'e2e done']) {
    await fetch(`${base}/todos`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title }),
    });
  }
  await patch(2, JSON.stringify({ done: true }));
  const get = async (q) => (await fetch(`${base}/todos${q}`)).json();
  assert.deepEqual(await get('?done=true'), { items: [{ id: 2, title: 'e2e done', done: true }] });
  assert.deepEqual(await get('?done=false'), { items: [{ id: 1, title: 'e2e open', done: false }] });
  assert.deepEqual((await get('')).items.map((t) => t.id), [1, 2]);
});
