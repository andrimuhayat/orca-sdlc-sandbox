import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../../src/app.js';
import { memoryStore } from '../../src/store.js';

async function withServer(fn) {
  const server = http.createServer(createApp(memoryStore()));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await fn(`http://127.0.0.1:${server.address().port}`);
  } finally {
    server.close();
  }
}

// Registers (ignoring the status, so a second login of the same user works) and logs in; returns the token.
async function signIn(base, email = 'ani@example.test') {
  const body = JSON.stringify({ email, password: 'kata-sandi-ani' });
  const json = { method: 'POST', headers: { 'content-type': 'application/json' }, body };
  await fetch(`${base}/users`, json);
  return (await (await fetch(`${base}/sessions`, json)).json()).token;
}
const auth = (token) => ({ authorization: `Bearer ${token}` });

const post = (base, body, token) =>
  fetch(`${base}/todos`, { method: 'POST', headers: { 'content-type': 'application/json', ...auth(token) }, body });

test('GET /health returns ok', () =>
  withServer(async (base) => {
    const res = await fetch(`${base}/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: 'ok' });
  }));

test('POST /todos creates a todo and GET /todos lists it', () =>
  withServer(async (base) => {
    const token = await signIn(base);
    const created = await post(base, JSON.stringify({ title: 'Buy milk' }), token);
    assert.equal(created.status, 201);
    assert.deepEqual(await created.json(), { id: 1, title: 'Buy milk', done: false });
    const list = await (await fetch(`${base}/todos`, { headers: auth(token) })).json();
    assert.deepEqual(list, { items: [{ id: 1, title: 'Buy milk', done: false }] });
  }));

test('POST /todos rejects an empty title', () =>
  withServer(async (base) => {
    const token = await signIn(base);
    const res = await post(base, JSON.stringify({ title: '  ' }), token);
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error.code, 'invalid_title');
  }));

test('POST /todos rejects a body that is not JSON', () =>
  withServer(async (base) => {
    const token = await signIn(base);
    const res = await post(base, '{bad', token);
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error.code, 'invalid_json');
  }));

test('unknown route returns 404', () =>
  withServer(async (base) => {
    const res = await fetch(`${base}/nope`);
    assert.equal(res.status, 404);
  }));

const patch = (base, id, body, token) =>
  fetch(`${base}/todos/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json', ...auth(token) }, body });

test('PATCH /todos/:id sets done and returns the todo', () =>
  withServer(async (base) => {
    const token = await signIn(base);
    const created = await post(base, JSON.stringify({ title: 'Buy milk' }), token);
    assert.deepEqual(await created.json(), { id: 1, title: 'Buy milk', done: false });
    const res = await patch(base, '1', JSON.stringify({ done: true, title: 'ignored' }), token);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { id: 1, title: 'Buy milk', done: true });
    const list = await (await fetch(`${base}/todos`, { headers: auth(token) })).json();
    assert.deepEqual(list, { items: [{ id: 1, title: 'Buy milk', done: true }] });
    const reopened = await patch(base, '1', JSON.stringify({ done: false }), token);
    assert.equal(reopened.status, 200);
    assert.deepEqual(await reopened.json(), { id: 1, title: 'Buy milk', done: false });
  }));

test('PATCH /todos/:id gives 404 not_found for an unknown or malformed id', () =>
  withServer(async (base) => {
    const token = await signIn(base);
    await post(base, JSON.stringify({ title: 'Buy milk' }), token);
    for (const id of ['2', 'abc', '0', '01', '-1', '1.5', '2147483648']) {
      const res = await patch(base, id, JSON.stringify({ done: true }), token);
      assert.equal(res.status, 404, id);
      assert.deepEqual(await res.json(), { error: { code: 'not_found', message: 'no such todo' } });
    }
    const list = await (await fetch(`${base}/todos`, { headers: auth(token) })).json();
    assert.equal(list.items[0].done, false);
  }));

test('PATCH /todos/:id gives 400 invalid_done for a missing or non-boolean done', () =>
  withServer(async (base) => {
    const token = await signIn(base);
    await post(base, JSON.stringify({ title: 'Buy milk' }), token);
    for (const body of ['', '{}', '{"done":"true"}', '{"done":1}', '{"done":null}', 'null', '[]', '"done"']) {
      const res = await patch(base, '1', body, token);
      assert.equal(res.status, 400, body);
      assert.deepEqual(await res.json(), { error: { code: 'invalid_done', message: 'done must be true or false' } });
    }
    const bad = await patch(base, '1', '{bad', token);
    assert.equal(bad.status, 400);
    assert.equal((await bad.json()).error.code, 'invalid_json');
    const list = await (await fetch(`${base}/todos`, { headers: auth(token) })).json();
    assert.equal(list.items[0].done, false);
  }));

test('other methods on /todos/:id and PATCH /todos return 404 no such route', () =>
  withServer(async (base) => {
    const token = await signIn(base);
    await post(base, JSON.stringify({ title: 'Buy milk' }), token);
    for (const [method, path] of [['GET', '/todos/1'], ['PUT', '/todos/1'], ['DELETE', '/todos/1'], ['PATCH', '/todos']]) {
      const res = await fetch(`${base}${path}`, { method });
      assert.equal(res.status, 404, `${method} ${path}`);
      assert.deepEqual(await res.json(), { error: { code: 'not_found', message: 'no such route' } });
    }
  }));

test('GET /todos filters by the done parameter', () =>
  withServer(async (base) => {
    const token = await signIn(base);
    for (const title of ['a', 'b', 'c']) await post(base, JSON.stringify({ title }), token);
    await patch(base, '2', JSON.stringify({ done: true }), token);
    const get = async (q) => (await fetch(`${base}/todos${q}`, { headers: auth(token) })).json();
    assert.deepEqual(await get('?done=true'), { items: [{ id: 2, title: 'b', done: true }] });
    assert.deepEqual(await get('?done=false'), {
      items: [
        { id: 1, title: 'a', done: false },
        { id: 3, title: 'c', done: false },
      ],
    });
    assert.deepEqual((await get('')).items.map((t) => t.id), [1, 2, 3]);
  }));

test('GET /todos gives 400 invalid_done for any other done value', () =>
  withServer(async (base) => {
    const token = await signIn(base);
    await post(base, JSON.stringify({ title: 'a' }), token);
    for (const q of ['done=', 'done=1', 'done=TRUE', 'done=yes', 'done=true&done=false', 'done=true&done=true']) {
      const res = await fetch(`${base}/todos?${q}`, { headers: auth(token) });
      assert.equal(res.status, 400, q);
      assert.deepEqual(await res.json(), { error: { code: 'invalid_done', message: 'done must be true or false' } });
    }
  }));
