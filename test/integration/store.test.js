import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { pgStore } from '../../src/store.js';

let store;
before(async () => {
  store = await pgStore();
  await store.reset();
});
after(() => store.close());

test('pgStore creates and lists todos in id order', async () => {
  await store.create('first');
  await store.create('second');
  const rows = await store.list();
  assert.deepEqual(
    rows.map((r) => r.title),
    ['first', 'second'],
  );
  assert.equal(rows[0].done, false);
});

test('pgStore gives existing rows done false when the table lacks the column', async () => {
  const client = new pg.Client({
    host: process.env.DB_HOST ?? '127.0.0.1',
    port: Number(process.env.DB_PORT ?? 15432),
    database: process.env.DB_NAME ?? 'app',
    user: process.env.DB_USER ?? 'postgres',
    password: process.env.DB_PASSWORD ?? 'dev',
  });
  await client.connect();
  try {
    await client.query('DROP TABLE IF EXISTS todos');
    await client.query('CREATE TABLE todos (id serial PRIMARY KEY, title text NOT NULL)');
    await client.query("INSERT INTO todos (title) VALUES ('legacy item')");
  } finally {
    await client.end();
  }
  const first = await pgStore();
  const second = await pgStore();
  try {
    assert.deepEqual(await second.list(), [{ id: 1, title: 'legacy item', done: false }]);
  } finally {
    await second.reset();
    await first.close();
    await second.close();
  }
});

test('pgStore.setDone returns the updated todo and null for an unknown id', async () => {
  await store.reset();
  const { id } = await store.create('pg item');
  assert.deepEqual(await store.setDone(id, true), { id, title: 'pg item', done: true });
  assert.equal(await store.setDone(id + 1, true), null);
  const reopened = await pgStore();
  try {
    assert.deepEqual(await reopened.list(), [{ id, title: 'pg item', done: true }]);
  } finally {
    await reopened.close();
  }
});

test('pgStore.list filters by done', async () => {
  await store.reset();
  const open = await store.create('open item');
  const closed = await store.create('done item');
  await store.setDone(closed.id, true);
  assert.deepEqual(await store.list({ done: true }), [{ id: 2, title: 'done item', done: true }]);
  assert.deepEqual(await store.list({ done: false }), [{ id: 1, title: 'open item', done: false }]);
  assert.deepEqual(await store.list(), [open, { ...closed, done: true }]);
});
