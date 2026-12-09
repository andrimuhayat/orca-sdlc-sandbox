# ADR PROJ1-3: Todos belong to the user of the bearer token; todos without an owner stay hidden

- Status: accepted
- Date: 2026-12-10
- Story: PROJ1-3, "As an API user I want my todos to be visible and changeable only by me."
- Builds on docs/adr/PROJ1-2.md. Supersedes nothing.

## Context

- docs/adr/PROJ1-2.md added users and opaque sessions, plus `bearerToken(req)`, `authenticate(req)` and `unauthorized(res)` in `src/app.js`, and left `/todos` open. It named the integer `users.id` as the target of a foreign key from `todos`, and left the fate of todos without an owner to this ADR.
- Databases created before this story hold `todos` rows that nobody owns. No user exists to give them to.
- `src/store.js` has two stores with one interface: `memoryStore` for unit tests and `pgStore` for the server, integration and e2e tests. Schema changes run when `pgStore()` starts. Each change is idempotent and is one statement (AGENTS.md).
- test/integration/store.test.js does not change. It calls `create(title)`, `list()`, `list({ done })` and `setDone(id, done)` with no user and expects rows of exactly `{ id, title, done }`. It also expects a row from a table created before the `done` column to survive two starts and be returned by `list()`.
- PR 6 (PROJ1-1, pagination) is open and changes the same list path.

## Decision

### 1. HTTP

`GET /todos`, `POST /todos` and `PATCH /todos/:id` need `Authorization: Bearer <token>`, parsed as in docs/adr/PROJ1-2.md §3. Each of the three branches in `createApp` starts with `authenticate(req)`. When that returns null, the route answers with `unauthorized(res)`:

```http
GET /todos?done=maybe

HTTP/1.1 401 Unauthorized
content-type: application/json
www-authenticate: Bearer

{"error":{"code":"unauthorized","message":"a valid bearer token is required"}}
```

- The 401 comes before the `done` query check, before the body is read and before the id check. A request without a valid session reaches neither validation nor the store.
- With a valid token, every status code and body is the same as before this story. A todo is still exactly `{"id","title","done"}`, and the owner never appears in a response.
- `PATCH` on another user's todo gives the same 404 `not_found` "no such todo" as an unknown id, so the response does not confirm that the id exists.
- Other methods and paths under `/todos` still give 404 "no such route" with no auth check.

### 2. Schema

One statement, run in `pgStore()` after `CREATE TABLE IF NOT EXISTS users`:

```sql
ALTER TABLE todos ADD COLUMN IF NOT EXISTS user_id integer REFERENCES users (id)
```

- The column is nullable, with no default and no backfill. Adding it rewrites no row, and the foreign key check passes because every existing value is NULL. No row is lost.
- The foreign key keeps the default action, NO ACTION. No code deletes users. A later account-deletion story chooses CASCADE or SET NULL.
- No index. The table is small and synthetic.
- The earlier statements in `pgStore()` do not change. A second start finds the column and does nothing.

### 3. Todos without an owner

`user_id NULL` means the todo has no owner. Such rows are kept. They are never deleted and never given to a user. The routes always pass the caller's integer id, and the store compares owners with `IS NOT DISTINCT FROM`. So an ownerless row is listed for no user, and `PATCH` on it gives 404 for every user.

### 4. Store interface

Same behavior in `memoryStore` and `pgStore`:

```js
list({ done, userId = null } = {})  → Promise<{ id, title, done }[]>        // that owner's rows, ascending id
create(title, userId = null)         → Promise<{ id, title, done }>
setDone(id, done, userId = null)     → Promise<{ id, title, done } | null>  // null: no row with that id and owner
```

- `userId` is the caller's `users.id`. When it is left out it is null, which selects only ownerless rows. It never means "all rows".
- `pgStore` filters with `user_id IS NOT DISTINCT FROM $n::integer` and keeps explicit column lists (`RETURNING id, title, done`). `setDone` is a single `UPDATE ... WHERE id = $1 AND user_id IS NOT DISTINCT FROM $3::integer` with no read before it, so checking the owner and changing the row happen in one step.
- `memoryStore` keeps `userId` on its internal rows and builds each returned `{ id, title, done }` field by field.
- Rule for later stories: every query on `todos` filters by owner, including `listPage()` from PROJ1-1.

### 5. `reset()`

`pgStore.reset()` stays `TRUNCATE todos, sessions, users RESTART IDENTITY`. Postgres allows truncating `users` because `todos` and `sessions`, the tables that reference it, are truncated in the same statement. `memoryStore` still has no `reset()`.

### 6. Tests

Only tests that call `/todos` over HTTP change, and only by adding a register and login step and sending the token. This is the user's exception written in the story. In test/e2e/api.test.js, `reset()` also empties `users`, so each test logs in after its own reset, with a new synthetic email for each login.

## Rejected alternatives

- Leaving out the owner means "all rows": a route that forgot to pass the id would expose every owned todo. With null, the same mistake reaches only ownerless rows.
- `user_id NOT NULL`, with ownerless rows deleted or given to a placeholder user: the legacy store test and AC4 require the rows to stay, and a placeholder account would own data that no real user created.
- New owner-aware methods next to unchanged `list`, `create` and `setDone`: that gives two interfaces, and a route could still call the unfiltered one.
- `ON DELETE CASCADE`, as `sessions` uses: sessions are credentials, but todos are user content. Whether deleting an account deletes its todos belongs to the account-deletion story.
- One auth check around all `/todos` paths: the router has no middleware, and three explicit calls leave the 404 routing of other methods unchanged.

## Consequences

- Breaking change: a client that calls `/todos` without a token now gets 401. The sandbox has no external clients, and README.md documents the change.
- Todos created before this story cannot be reached over HTTP until a later story gives them to someone or deletes them. That choice is open for the user.
- Deleting a user who owns todos fails with foreign key error 23503 until an account-deletion story picks an action.
- `GET /todos` scans the whole table and filters on `user_id`. To use a later index, the filter must be written as `user_id = $n`, because Postgres 16 uses no index for `IS NOT DISTINCT FROM`.
- A store call without `userId` sees only ownerless rows. On purpose, no todo method reads or changes every owner's rows.
- Whichever of this PR and PR 6 merges second must add the auth check and the owner filter to the paginated list.
- Unit tests get slower: each `/todos` test pays one registration and one login scrypt, about 0.2 s.
