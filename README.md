# Secret Chat

Anonymous, real-time rooms built with React, Vite, Express, and Socket.IO. One Node.js process owns all active rooms. No account, database, or external service is required.

## Run locally

Use Node.js 22.13+ on the 22.x line, or Node.js 24+ and npm. Run commands from the repository root. npm workspaces install both the client and server.

```sh
npm ci
cp .env.example .env  # optional, the defaults work without this file
npm run dev
```

Open [localhost:5173](http://localhost:5173) in two tabs. Create a room in one, then enter the six digits in the other. An invite link fills in the code and leaves the choice to join to the recipient. The two tabs have independent socket sessions.

For a production build served by Express, stop the development servers first and run

```sh
npm run build
npm start
```

Open [localhost:3100](http://localhost:3100). The build checks the server files and bundles the client into `client/dist`. The production server serves that directory and Socket.IO on the same port. During development, Vite proxies `/socket.io` to Express.

### Configuration

Edit the root `.env` and restart the processes. Shell variables take precedence.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3100` | Express and Socket.IO port, also used by the Vite proxy |
| `MAX_ROOM_SIZE` | `50` | Maximum simultaneous participants per room, including the creator |
| `CREATE_LIMIT_PER_MINUTE` | `10` | Successful creations per connecting IP in a rolling minute |
| `CORS_ORIGINS` | Local development and preview origins | Comma-separated exact origins including protocol and port, without trailing slashes |

Same-origin WebSocket requests are accepted. The server checks WebSocket handshake origins as well as configuring HTTP CORS. Include the actual frontend origin in `CORS_ORIGINS` if using a separate domain or a different Vite port. Configure a reverse proxy to pass WebSocket upgrades and preserve the Host header. The IP limiter uses the direct peer address. Behind a proxy, apply per-client rate limits at the trusted edge to avoid treating everyone as one IP.

## Tests

```sh
npm test
```

The Node test runner exercises code collisions and reuse, capacity, membership, last-leave cleanup, cancellation on rejoin, and the exact five-minute boundary with fake timers. Socket integration tests use real connections on ephemeral local ports to check validation, isolation, throttling, and disconnects.

For the Chromium check, leave the app running and use another terminal.

```sh
npx playwright install chromium --only-shell
npm run browser
# Include the real five-minute wait against the production server
APP_URL=http://localhost:3100 WAIT_FOR_CLEANUP=1 npm run browser
```

The browser check defaults to the Vite URL. It opens two tabs, tests code and link copying, verifies that a late joiner sees no previous messages, exchanges text in both directions, reloads and rejoins, and leaves. With the wait enabled, it retries the code after 301 seconds and expects “Room not found.” Keep the server running continuously for that check.

## Socket events

The browser uses the default namespace over WebSocket. The table shows the basic arguments. Extended arguments are listed at the end. A dash means no arguments. Each connection can belong to one room.

| Client event | Payload | Result |
| --- | --- | --- |
| `create_room` | — | Create and enter a new room, then receive `room_created` |
| `join_room` | Six-digit string | Enter an existing room and receive `joined`. Repeating the same join leaves counts unchanged |
| `send_message` | Nonblank string, up to 1,000 UTF-16 code units | Broadcast trimmed text only to the current room, including the sender. Limit of five accepted messages per rolling second per socket |
| `leave_room` | — | Release membership, notify remaining participants, and acknowledge departure |
| `shuffle` | — | Request a new random nickname while outside a room |

| Server event | Payload | Recipient |
| --- | --- | --- |
| `identity` | `{ id, nickname }` | Connecting or shuffling socket |
| `room_created` | `{ code, count, nickname }` | Creator |
| `joined` | `{ code, count, nickname }` | Joining socket |
| `message` | `{ id, nickname, text, time }` | Current members. The ID identifies the sending socket and time is Unix milliseconds |
| `user_joined`, `user_left` | `{ nickname, count }` | Other members, with the updated count |
| `left` | — | Member who explicitly left |
| `error` | Human-readable string | Requesting socket |

## Lifecycle and privacy

- `server/roomManager.js` uses maps for rooms and socket membership. It generates codes with `crypto.randomInt`, retrying active or reserved codes. The final departure starts a five-minute timer. Rejoining cancels it. Expiry releases the code. A server restart removes all rooms immediately.
- The server relays messages without logging bodies or retaining chat history. React renders text as plain text. Messages live in memory in each participant's browser until they leave, reload, or disconnect. Other participants keep their own view. Reconnection starts a new anonymous session on the home screen and requires an explicit join.
- Anyone with a valid code can enter if space remains. Share codes privately. Invite links put the code in a URL fragment so it stays out of HTTP request paths. Use HTTPS/WSS for deployment. The server handles the plaintext, and participants can copy what they see. This app does not provide end-to-end encryption.
- Web Share is used where available, with clipboard and manual-copy fallbacks. Clipboard access and Web Share may require HTTPS or localhost.

## Scaling

Multiple instances would need the Socket.IO Redis adapter for cross-instance broadcasts. Move room records, membership, code reservations, expiry, and distributed rate counters to Redis as well. Reserve codes and enforce capacity atomically. Coordinate expiry with joins so an old timer cannot delete a newly occupied room. Keep message bodies out of persistent storage and disable message replay.

## GitHub Pages

[Secret Chat frontend](https://thesanjai.github.io/secret-chat/) is published by the Pages workflow on pushes to main. GitHub Pages serves the static client only. For real-time chat, run the Node server on a WebSocket-capable HTTPS host with Node 24, build command `npm ci && npm run build`, and start command `npm start`. Set its `CORS_ORIGINS` to `https://thesanjai.github.io`.

Set the repository Actions variable `VITE_SOCKET_URL` to the server's public HTTPS origin without a path. Run the Pages workflow again after changing it. The variable is public in the built client and must never contain credentials. Without it, the Pages client displays an offline notice. Local development still uses the Vite proxy.

## Render

[Deploy the free web service](https://render.com/deploy?repo=https://github.com/thesanjai/secret-chat) using the included `render.yaml`. The blueprint configures one Node service in Singapore and exposes `/healthz` for readiness checks. Use the assigned HTTPS URL for the Pages variable above. The free instance can sleep when idle, and a restart clears in-memory rooms.

## Replies, mentions and attachments

Enter an optional display name (24 characters maximum) or leave the field blank to use the generated nickname. Duplicate names receive a numeric suffix. Names are unverified. Active participants have distinct name colors.

Drag a message sideways or select its reply arrow. Select a quoted message to jump to the original. Use the smile icon to react, select another emoji to change it, or repeat the same emoji to remove it. Type `@` for the participant list. Use `@all` to highlight a message for everyone.

The paperclip accepts JPG, PNG, WebP, PDF, plain text, CSV and Markdown up to 5 MiB per file, with three upload attempts per 30 seconds per socket. Previews open inside the chat. Choose **Download** in a preview to save the original file. Downloads stay on the recipient’s device after leaving the room. The server keeps no file history. Only send files you trust and are comfortable sharing.

The socket protocol also supports these arguments and events. Send positional arguments in the listed order.

- `create_room(name?)` and `join_room(code, name?)` return the assigned nickname and current members with socket IDs and color indexes.
- `send_message(text, replyTo?)` and `send_file(filename, bytes, caption, replyTo)` broadcast a message with a server-generated UUID (`mid`), sender color, mention ranges, and optional reply reference and binary file. For files use an empty caption and null reply ID when omitted.
- `react(mid, emoji)` broadcasts `reaction` with the message ID, socket ID and emoji. Reactions and reply previews are resolved locally against messages the client has already received. The server keeps no message, file or reaction history.

Run `node checks/features.js` with the dev server running for the two-browser interaction and preview tests. Set `APP_URL` to test a deployment.
