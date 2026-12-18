# Secret Chat

[Open Secret Chat](https://thesanjai.github.io/secret-chat/) · [Architecture](#architecture) · [Message flow](#message-flow) · [Latency](#message-delivery-time) · [Run locally](#run-locally) · [Docker](#run-with-docker) · [Socket events](#socket-events) · [Deployment](#deployment)

Secret Chat lets people exchange messages and files in temporary rooms without creating accounts. Create a room, share its six-digit code, and chat with up to 50 participants by default. New arrivals see the current participants and only the messages sent after they join.

> **Privacy and downloads**
>
> The server relays message and file contents without keeping a history. It can read the contents in transit through the application. Anyone with the code can join an available room, and recipients can keep downloads, copies, and screenshots.

## Using a room

1. **Choose a name.** Leave the name blank for a random nickname such as `Silent Fox 42`, use shuffle, or enter a display name. Each active participant has a name color. Duplicate names get a numeric suffix. Names are unverified.
2. **Create or join.** Select **Create room** or enter a six-digit code and select **Join room**. Copy the code or share the invite link. The link fills in the code and waits for the recipient to join.
3. **Reply or react.** Drag a message sideways or use the reply arrow. Select a quote to jump to its original. Use the smile icon to react, choose a different emoji to change it, or select the same emoji again to remove it.
4. **Mention someone.** Type `@` to open the participant list. Choose a name or use `@all` to highlight a message for everyone in the room.
5. **Send a file.** Use the paperclip, optionally add a caption, and send. Open the attachment to preview it or select **Download** to save the original. Supported formats are JPG, PNG, WebP, PDF, TXT, CSV, and Markdown, up to 5 MiB each.

## Architecture

GitHub Pages delivers the web app. Once loaded, each browser opens its own secure WebSocket connection directly to the Node.js service on Render. Chat traffic travels through that connection. GitHub Pages never handles room messages.

```mermaid
flowchart TB
    Pages["GitHub Pages · React bundle"]
    A["Browser A · local chat state"]
    B["Browser B · local chat state"]
    Pages -->|HTTPS assets| A
    Pages -->|HTTPS assets| B
    subgraph Render["Render · one Node.js process"]
        HTTP["Express · static files and /healthz"]
        IO["Socket.IO · connections and broadcasts"]
        Events["Event handlers · validation and rate limits"]
        Rooms["RoomManager · membership and expiry timers"]
        IO <--> Events
        Events <--> Rooms
    end
    A <-->|WSS| IO
    B <-->|WSS| IO
    Health["Health check"] -->|HTTPS| HTTP
```

Express and Socket.IO share one HTTP server and port. Express can also serve the production build directly. The browser uses WebSocket transport exclusively, so a proxy must allow WebSocket upgrades on `/socket.io/`.

### Tech stack and source map

| Layer | Technology | Responsibility and code |
| --- | --- | --- |
| Browser UI | React 19, Vite 7, plain CSS, Lucide, Manrope | [Home](client/src/Home.jsx), [chat](client/src/Chat.jsx), [messages](client/src/Message.jsx), [responsive styles](client/src/style.css) |
| Client connection | Socket.IO Client 4, React hooks | [useChat.js](client/src/useChat.js) opens the socket, subscribes to events, and resets session state |
| Attachments | File and Blob APIs, Canvas, PDF.js 6 | [Viewer.jsx](client/src/Viewer.jsx) previews content and downloads original bytes |
| HTTP and WebSocket server | Node.js 24 in deployment, Express 5, Socket.IO 4 | [index.js](server/index.js) configures origins, the HTTP server, static assets, and health checks |
| Event handling | JavaScript, Node.js crypto | [socketHandlers.js](server/socketHandlers.js) routes events. [content.js](server/content.js) resolves mentions and defines validation rules for names, references, reactions, and attachments |
| Room state | In-memory JavaScript maps, sets, and timers | [roomManager.js](server/roomManager.js) allocates codes, tracks membership, enforces capacity, and expires rooms independently of Socket.IO |
| Tests and delivery | Node test runner, Playwright, npm workspaces, GitHub Actions | [Server tests](server/test), [browser checks](checks), [Pages workflow](.github/workflows/pages.yml), [Render blueprint](render.yaml) |

Exact dependency versions are pinned in [package-lock.json](package-lock.json).

## Message flow

The server derives the destination room and sender identity from the connected socket. A client sends text and an optional reply reference. It cannot choose a different destination by attaching a room code to the message.

```mermaid
sequenceDiagram
    participant A as Alice
    participant S as Socket.IO server
    participant B as Bob
    A->>S: Connect over WSS
    S-->>A: identity
    A->>S: create_room
    S-->>A: room_created with code and roster
    B->>S: Connect over WSS
    S-->>B: identity
    B->>S: join_room with code
    S-->>B: joined with current roster
    S-->>A: user_joined
    A->>S: send_message with text
    S->>S: Check membership, payload and rate
    alt Accepted
        S->>S: Assign message UUID, time and mentions
        S-->>A: message
        S-->>B: message
        B->>S: react with message UUID and emoji
        S-->>A: reaction
        S-->>B: reaction
    else Rejected
        S-->>A: error with reason
    end
    B->>S: leave_room
    S-->>B: left
    S-->>A: user_left
```

**What connects the messages?** Each socket has an `id` identifying a connection. Each accepted message has a separate `mid` identifying that message. The server broadcasts to the current room, including the sender. Both browsers append the server event to their local message lists. Seeing your own message confirms the server echoed it. There are no per-recipient delivery or read receipts.

- **Replies** carry the original `mid` in `replyTo`. The browser looks up the quote locally. Someone who joined later sees “Earlier message unavailable” if the original is missing.
- **Reactions** carry the target `mid`, reacting socket ID, and emoji. Each browser updates its own reaction counts. The server validates ID format without storing a message index.
- **Mentions** are matched against the current roster, with longer names matched first. The server sends text ranges and target IDs so each browser can highlight its own mentions and `@all`.
- **Files** travel as binary data over the same connection. Each recipient previews the bytes in memory. Downloading creates a browser-local URL for the original file, which the viewer revokes on close. No public file URL or server-side file archive is created.

## Message delivery time

In a live test of **20 short text messages**, the median time from pressing Enter to the receiving browser adding the message to its page was **85.5 ms**. The average was **103.7 ms**.

| Fastest | Median | Average | 95th percentile | Slowest |
| ---: | ---: | ---: | ---: | ---: |
| 66 ms | 85.5 ms | 103.7 ms | 187 ms | 196 ms |

**How it was measured.** Two Chromium tabs on the same machine opened the public GitHub Pages app and joined the same room on an awake Render service. Playwright alternated senders, waiting about 300 ms after each delivery. A keydown listener recorded the start. A `MutationObserver` recorded the receiving tab adding a message element. Both timestamps used `performance.timeOrigin + performance.now()`.

This measures browser processing, network travel in both directions through the server, and the receiving DOM update. It excludes startup, file transfers, final screen paint, and human reading time. Distance, connection quality, room size, server load, and waking an idle service can change the result. Use this small sample as a baseline for comparison.

<details>
<summary>View the 20 measured times in milliseconds</summary>

Sorted from fastest to slowest, rounded to whole milliseconds. The 95th percentile uses the 19th observation in this ordered sample.

```text
66  73  74  74  76  76  77  78  84  85
86  86 100 104 108 115 148 181 187 196
```

</details>

## Room lifecycle and privacy

```mermaid
stateDiagram-v2
    [*] --> Active: Create room
    Active --> Active: Join or leave while members remain
    Active --> Empty: Last member leaves or disconnects
    Empty --> Active: Rejoin before expiry and cancel timer
    Empty --> [*]: Five minutes pass and code is released
```

The five-minute timer starts when the **last participant leaves**. A quiet room with connected members stays active. During the grace period the code remains reserved. Rejoining restores access to the room without restoring prior messages.

| Location | What it holds | When it clears |
| --- | --- | --- |
| Node.js process | Room codes, member IDs, nicknames, color indexes, expiry timers, and rate counters | Members leave, rooms expire, or counters age out. Restarting the process clears all rooms immediately |
| Browser session | Visible messages, replies, reactions, and received file bytes | Leaving, reloading, or disconnecting clears the local conversation. Other members keep their own view |
| Recipient device | Files saved with Download and any copies made outside the app | The recipient controls these copies |

The server uses `crypto.randomInt(100000, 1000000)` and retries collisions. A reconnect creates a new socket session and requires an explicit join. The server never replays missed messages or logs message bodies.

**Security considerations**

- HTTPS and WSS protect the connection. Secret Chat does not provide end-to-end encryption. A nickname does not conceal a participant's network address from the service.
- Treat the room code as an invitation. Invite links use a URL fragment such as `/#123456`, keeping the code out of the initial HTTP request. The browser submits it over the socket when joining.
- React renders text without interpreting it as HTML. Attachment checks cover filename, size, supported extensions and basic content signatures. They do not scan for malware. Only open files from people you trust.

## Run locally

Use Node.js 24 and npm to match the deployment. Node.js 22.13+ on the 22.x line also works. Run commands from the repository root. npm workspaces install both the client and server.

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

## Run with Docker

From the repository root, build one image for the React client and Socket.IO server. Docker runs the server tests and builds the frontend during the build. The final image runs as the non-root `node` user.

```sh
docker build -t secret-chat:local .
docker run --rm --name secret-chat -p 127.0.0.1:3100:3100 secret-chat:local
```

Open [localhost:3100](http://localhost:3100) in two tabs. The bundled client connects to the same origin, so you only need one port. If port 3100 is busy, use `-p 127.0.0.1:8080:3100` and open [localhost:8080](http://localhost:8080).

Check [the health endpoint](http://localhost:3100/healthz) or run `docker inspect --format '{{.State.Health.Status}}' secret-chat` in another terminal. Stop the container with `docker stop secret-chat`. Stopping it clears all rooms.

To override defaults, add `--env-file .env` before the image name. The build excludes local environment files. If you change `PORT`, update the container side of the port mapping to match. For a public deployment, use HTTPS and a reverse proxy that supports WebSocket upgrades.

## Configuration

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
node checks/features.js
# Include the real five-minute wait against the production server
APP_URL=http://localhost:3100 WAIT_FOR_CLEANUP=1 npm run browser
```

The browser check defaults to the Vite URL. It opens two tabs, tests code and link copying, verifies that a late joiner sees no previous messages, exchanges text in both directions, reloads and rejoins, and leaves. With the wait enabled, it retries the code after 301 seconds and expects “Room not found.” Keep the server running continuously for that check.

The [feature check](checks/features.js) uses desktop and mobile viewport sizes. It checks custom names, colors, mentions, drag replies, reaction counts, and text, image, and PDF previews. It compares downloaded filenames and bytes with the originals. Both browser scripts accept `APP_URL` and create temporary rooms. They test behavior separately from the latency measurement above.

## Socket events

The client uses the default Socket.IO namespace. Each connection can belong to one chat room. Client arguments are positional, and `?` marks an optional argument.

### Browser to server

| Event and arguments | Effect |
| --- | --- |
| `shuffle()` | Request another generated nickname outside a room |
| `create_room(name?)` | Reserve a six-digit code and join as the first member |
| `join_room(code, name?)` | Enter an existing room using a six-digit string. Repeated joins from the same socket leave the count unchanged |
| `send_message(text, replyTo?)` | Send nonblank text and optionally reference a message UUID |
| `send_file(filename, bytes, caption, replyTo)` | Send binary data. Use an empty string for no caption and `null` for no reply |
| `react(mid, emoji)` | Toggle or change a reaction to a message |
| `leave_room()` | Remove membership and notify the remaining participants |

### Server to browser

| Event | Payload | Audience |
| --- | --- | --- |
| `identity` | `{ id, nickname }` | Connecting or shuffling socket |
| `room_created`, `joined` | `{ code, count, nickname, members }` | Creator or joiner, including the current roster |
| `user_joined`, `user_left` | `{ id, nickname, color, count }` | Other members of that room |
| `message` | `{ id, nickname, color, mid, text, time, mentions, replyTo?, file? }` | All current members, including the sender |
| `reaction` | `{ mid, emoji, id }` | All current members |
| `left` | No payload | Socket that explicitly left the room |
| `error` | Human-readable string | Requesting socket only |

Each roster entry has `{ id, nickname, color }`. The color is an index used by the UI. Message timestamps are Unix milliseconds. Each mention has `{ start, end, id }` with an exclusive end offset and a socket ID or `"all"`. File payloads contain `{ name, type, bytes }`.

### Limits

| Resource | Limit |
| --- | --- |
| Room size | 50 participants by default, including the creator |
| Room creation | 10 per connecting IP per rolling minute by default |
| Display name | 24 UTF-16 code units before normalization. Letters, combining marks, numbers, spaces, underscores, and hyphens are allowed. `all` and `you` are reserved |
| Text or caption | 1,000 UTF-16 code units. Some emoji consume more than one unit |
| Messages and attachments combined | 5 per rolling second per socket |
| File uploads | 3 attempts per 30 seconds per socket, up to 5 MiB per file |
| Reactions | 5 per rolling second per socket, one active reaction per user per message in the UI |

## Deployment

| Component | Live endpoint | Configuration |
| --- | --- | --- |
| React client | [GitHub Pages](https://thesanjai.github.io/secret-chat/) | [Pages workflow](.github/workflows/pages.yml) |
| Node service | [Render](https://thesanjai-secret-chat.onrender.com/) | [Blueprint for a free service in Singapore](render.yaml) |
| Health check | [GET /healthz](https://thesanjai-secret-chat.onrender.com/healthz) | Returns HTTP 200 and `OK` when the HTTP server is responding |

1. [Deploy the Render blueprint](https://render.com/deploy?repo=https://github.com/thesanjai/secret-chat) or run one WebSocket-capable Node.js service. The blueprint builds with `npm ci --include=dev && npm run build` and starts with `npm start`.
2. Set the server's `CORS_ORIGINS` to the frontend origin, currently `https://thesanjai.github.io`. Omit the repository path and trailing slash.
3. In GitHub, choose **GitHub Actions** as the Pages source. Set the repository Actions variable `VITE_SOCKET_URL` to the backend HTTPS origin, currently `https://thesanjai-secret-chat.onrender.com`. Keep credentials out of client build variables.
4. Push to `main` or run [the Pages workflow](https://github.com/thesanjai/secret-chat/actions/workflows/pages.yml) manually. It installs dependencies, runs server tests, builds with `VITE_BASE_PATH=/secret-chat/` for this repository, and publishes `client/dist`. Rebuild after changing the socket URL.
5. Check both deployments against the intended commit. If Render has not picked up the change, choose **Manual Deploy → Deploy latest commit** in the service dashboard. A backend restart disconnects active users and clears rooms. Verify the public site by creating a room in one tab and joining from another.

### Troubleshooting

| Symptom | What to check |
| --- | --- |
| The page says **Offline** | Check the Pages build's `VITE_SOCKET_URL` and rerun the workflow |
| The page stays on **Connecting…** | Open the health check. An idle free instance may need time to wake up. If HTTP works, verify the allowed origin and WebSocket upgrade in the browser's Network panel |
| Basic chat works but new events fail | Compare the deployed GitHub Pages and Render revisions. A successful frontend build does not update the running server by itself |
| Room not found | Check the six digits, whether the room was empty for five minutes, and whether the backend restarted |

## Scaling beyond one instance

One process currently owns room state. Adding independent replicas would split participants across separate maps and could allocate the same room code twice.

For multiple instances, use the **Socket.IO Redis adapter** to deliver broadcasts across processes. Move code reservations, membership, participant metadata, room expiry, and rate counters into shared Redis state. Reserve codes and enforce capacity atomically. Coordinate rejoin and expiry so an old timer cannot remove an occupied room. Keep message bodies and file data out of persistent storage and preserve the no-replay behavior.
