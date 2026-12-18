import express from 'express'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { Server } from 'socket.io'
import { RoomManager } from './roomManager.js'
import { register } from './socketHandlers.js'
import { config } from './config.js'

const app = express()
const server = createServer(app)
const io = new Server(server, {
  cors: { origin: config.origins },
  maxHttpBufferSize: 5 * 1024 * 1024 + 16384,
  allowRequest(req, done) {
    const origin = req.headers.origin
    done(
      null,
      !origin ||
        config.origins.includes(origin) ||
        ['http://', 'https://'].some((prefix) => origin === prefix + req.headers.host),
    )
  },
})

register(io, new RoomManager(config.maxRoomSize), config.createLimit)
app.get('/healthz', (_req, res) => res.sendStatus(200))
app.use(express.static(fileURLToPath(new URL('../client/dist', import.meta.url))))
server.listen(config.port, () => console.log('Secret Chat listening on port', config.port))
