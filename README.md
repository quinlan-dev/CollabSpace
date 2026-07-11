# CollabSpace

A real-time collaborative workspace. Shared documents with live cursors, presence, and instant sync, so a whole team can type in the same document at once without stepping on each other.

Built with Node.js, React, WebSockets, MongoDB, and Redis. Concurrent edits are reconciled with operational transformation on the server, JWT authentication and per-document roles control who can see and edit what, and Redis pub/sub broadcasts edit events across server instances for horizontal scaling.

## How it works

- Every edit is a single splice operation (position, delete count, inserted text) sent over one WebSocket.
- The server holds the authoritative revision per document. Ops based on older revisions are transformed over everything that landed since, then applied and broadcast. Clients rebase their unacknowledged ops the same way, so all copies converge even when people edit the same sentence simultaneously.
- Cursor positions and presence ride the same socket, giving named color-coded carets for everyone in the room.
- Documents persist to MongoDB (debounced as you type). Redis pub/sub mirrors ops to other server instances serving the same room.
- No MongoDB or Redis around? The server falls back to an in-memory store and an in-process event bus, so the whole product runs with nothing but Node.

## Quick start

Requires Node 20 or newer.

```bash
npm install
npm run dev
```

That starts the API on http://localhost:4000 and the Vite dev server on http://localhost:5173. Open the latter, create an account, create a document, then open the same doc in a second browser (or an incognito window with a second account you shared it with) and type in both.

### Production build

```bash
npm run build
npm start
```

`npm start` serves the built frontend and the API from a single server on port 4000.

### Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4000` | HTTP and WebSocket port |
| `JWT_SECRET` | dev value | Token signing secret, set a long random one in production |
| `MONGO_URL` | unset | MongoDB connection string, enables persistence |
| `REDIS_URL` | unset | Redis connection string, enables multi-instance pub/sub |

## API overview

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET /api/docs`, `POST /api/docs`
- `GET /api/docs/:id`, `PATCH /api/docs/:id`, `DELETE /api/docs/:id`
- `POST /api/docs/:id/share` with `{ email, role }` where role is `editor` or `viewer`
- `DELETE /api/docs/:id/share/:email`
- `GET /api/health`
- WebSocket at `/ws?docId=...&token=...`

## Tests

```bash
npm test
```

Runs the operational transformation suite, including a 2000-case fuzzer that checks concurrent edits converge to identical text from both sides.

## Deploying for free

See [LAUNCH_GUIDE.md](LAUNCH_GUIDE.md) for a walkthrough of launching this publicly at zero cost and linking it from a portfolio site.

## License

MIT
