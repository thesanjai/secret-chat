import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { Server } from 'socket.io'
import { io } from 'socket.io-client'
import { RoomManager } from '../roomManager.js'
import { register } from '../socketHandlers.js'

async function setup(t, limit = 10) {
  const server = new Server(0)
  const rooms = new RoomManager(2)
  register(server, rooms, limit)
  const clients = []
  t.after(async () => {
    clients.forEach((client) => client.disconnect())
    await server.close()
  })
  const { port } = server.httpServer.address()
  async function connect() {
    const socket = io('http://localhost:' + port, { transports: ['websocket'] })
    clients.push(socket)
    await once(socket, 'identity')
    return socket
  }
  return { rooms, connect }
}

async function request(socket, event, reply, ...data) {
  const response = once(socket, reply, { signal: AbortSignal.timeout(3000) })
  socket.emit(event, ...data)
  return (await response)[0]
}

test('malformed payloads and nonmember messages fail without broadcasting', async (t) => {
  const { connect } = await setup(t)
  const a = await connect()
  assert.match(await request(a, 'send_message', 'error', 'outside'), /Join/)
  assert.match(await request(a, 'join_room', 'error', 123456), /6-digit/)
  assert.match(await request(a, 'create_room', 'error', {}), /payload/)
  await request(a, 'create_room', 'room_created')
  let received = 0
  a.on('message', () => received++)
  for (const value of [false, null, {}, ['hello'], ' ', 'a'.repeat(1001)]) {
    assert.match(await request(a, 'send_message', 'error', value), /1000/)
  }
  assert.match(await request(a, 'send_message', 'error', 'ok', 'extra'), /payload/)
  assert.equal(received, 0)
  const text = 'a'.repeat(1000)
  assert.equal((await request(a, 'send_message', 'message', text)).text, text)
})

test('messages are limited per socket and creations per IP across connections', async (t) => {
  const { connect } = await setup(t, 1)
  const a = await connect()
  const b = await connect()
  const { code } = await request(a, 'create_room', 'room_created')
  assert.match(await request(b, 'create_room', 'error'), /Too many/)
  await request(b, 'join_room', 'joined', code)
  for (let i = 0; i < 5; i++) await request(a, 'send_message', 'message', 'allowed')
  assert.match(await request(a, 'send_message', 'error', 'excess'), /Slow down/)
  assert.equal((await request(b, 'send_message', 'message', 'independent')).id, b.id)
})

test('duplicate joins, room isolation and disconnect cleanup', async (t) => {
  const { connect, rooms } = await setup(t)
  const a = await connect()
  const b = await connect()
  const c = await connect()
  const { code } = await request(a, 'create_room', 'room_created')
  let joins = 0
  let leaked = false
  a.on('user_joined', () => joins++)
  c.on('message', () => {
    leaked = true
  })
  await request(c, 'create_room', 'room_created')
  await request(b, 'join_room', 'joined', code)
  assert.equal((await request(b, 'join_room', 'joined', code)).count, 2)
  await request(a, 'send_message', 'message', 'only here')
  const left = once(a, 'user_left', { signal: AbortSignal.timeout(3000) })
  const id = b.id
  b.disconnect()
  assert.equal((await left)[0].count, 1)
  assert.equal(rooms.roomOf(id), undefined)
  assert.equal(joins, 1)
  await request(c, 'leave_room', 'left')
  assert.equal(leaked, false)
})
