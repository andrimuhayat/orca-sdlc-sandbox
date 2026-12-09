# orca-sdlc-sandbox

Sandbox for testing an agentic SDLC pipeline on Orca: a small todo API (Node 22, Postgres 16) with synthetic data. Agent rules live in `AGENTS.md`; skills in `.claude/skills/`.

```
cp .env.example .env
docker compose up -d --wait
npm ci && npm test && npm run test:e2e
```

## API

Todos are `{"id": number, "title": string, "done": boolean}`. New todos have `done` false.

The three `/todos` routes need `Authorization: Bearer <token>`. To get a token, `POST /users` with `{"email": "...", "password": "..."}`, then `POST /sessions` with the same body, which returns `{"token": "..."}`. Without a valid token they answer 401 `unauthorized`. A todo belongs to the user whose token created it: `GET /todos` lists only the caller's todos, and another user's todo id gives 404 `not_found`.

- `GET /todos[?done=true|false]`: list todos as `{"items":[...]}`, all of them or only the done or open ones.
- `POST /todos` with `{"title": "..."}`: create a todo, 201.
- `PATCH /todos/:id` with `{"done": true|false}`: set the done state, 200 with the todo.

Errors are `{"error":{"code","message"}}`: `invalid_title`, `invalid_done` and `invalid_json` (400), `unauthorized` (401), `not_found` (404).
