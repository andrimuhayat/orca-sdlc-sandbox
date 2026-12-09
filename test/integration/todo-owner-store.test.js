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

test('pgStore scopes list, create and setDone to the userId, and a call without one to ownerless rows', async () => {
  await store.reset();
  const ani = await store.createUser('ani@example.test', 'scrypt$synthetic');
  const budi = await store.createUser('budi@example.test', 'scrypt$synthetic');
  const a1 = await store.create('ani open', ani.id); // id 1
  const b1 = await store.create('budi item', budi.id); // id 2
  const a2 = await store.create('ani done', ani.id); // id 3
  const legacy = await store.create('ownerless'); // id 4
  assert.deepEqual(a1, { id: 1, title: 'ani open', done: false });
  assert.deepEqual(await store.setDone(a2.id, true, ani.id), { id: 3, title: 'ani done', done: true });
  assert.equal(await store.setDone(a1.id, true, budi.id), null);
  assert.equal(await store.setDone(legacy.id, true, ani.id), null);
  assert.deepEqual(await store.list({ userId: ani.id }), [a1, { ...a2, done: true }]);
  assert.deepEqual(await store.list({ done: true, userId: ani.id }), [{ ...a2, done: true }]);
  assert.deepEqual(await store.list({ done: false, userId: ani.id }), [a1]);
  assert.deepEqual(await store.list({ userId: budi.id }), [b1]);
  assert.deepEqual(await store.list(), [legacy]);
});

test('pgStore adds the owner once to a todos table from before the auth tables and keeps its rows ownerless', async () => {
  const client = new pg.Client({
    host: process.env.DB_HOST ?? '127.0.0.1',
    port: Number(process.env.DB_PORT ?? 15432),
    database: process.env.DB_NAME ?? 'app',
    user: process.env.DB_USER ?? 'postgres',
    password: process.env.DB_PASSWORD ?? 'dev',
  });
  await client.connect();
  let first;
  let second;
  try {
    await client.query('DROP TABLE IF EXISTS todos, sessions, users');
    await client.query('CREATE TABLE todos (id serial PRIMARY KEY, title text NOT NULL, done boolean NOT NULL DEFAULT false)');
    await client.query("INSERT INTO todos (title, done) VALUES ('legacy open', false), ('legacy done', true)");
    first = await pgStore();
    second = await pgStore();
    const legacy = [{ id: 1, title: 'legacy open', done: false }, { id: 2, title: 'legacy done', done: true }];
    assert.deepEqual(await second.list(), legacy);
    assert.deepEqual((await client.query('SELECT id, user_id FROM todos ORDER BY id')).rows,
      [{ id: 1, user_id: null }, { id: 2, user_id: null }]);
    const fks = await client.query("SELECT count(*)::int AS n FROM pg_constraint WHERE conrelid = 'todos'::regclass AND contype = 'f'");
    assert.equal(fks.rows[0].n, 1);
    const user = await second.createUser('ani@example.test', 'scrypt$synthetic');
    assert.deepEqual(await second.list({ userId: user.id }), []);
    assert.equal(await second.setDone(1, true, user.id), null);
    assert.deepEqual(await second.list(), legacy);
  } finally {
    await second?.reset();
    await first?.close();
    await second?.close();
    await client.end();
  }
});
