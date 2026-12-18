import { randomInt } from 'node:crypto'

function nickname() {
  const pick = (words) => words[randomInt(words.length)]
  return [
    pick([
      'Silent',
      'Brave',
      'Lucky',
      'Cosmic',
      'Misty',
      'Gentle',
      'Swift',
      'Clever',
      'Sunny',
      'Sleepy',
    ]),
    pick(['Fox', 'Owl', 'Panda', 'Otter', 'Wolf', 'Lynx', 'Koala', 'Robin', 'Raven', 'Tiger']),
    randomInt(10, 100),
  ].join(' ')
}

function allowed(times, limit, interval) {
  const now = Date.now()
  while (times.length && times[0] <= now - interval) times.shift()
  if (times.length >= limit) return false
  times.push(now)
  return true
}

export function register(io, rooms, createLimit) {
  const creations = new Map()
  io.on('connection', (socket) => {
    const { id } = socket
    const ip = socket.handshake.address
    const sent = []
    let name = nickname()
    const identify = () => socket.emit('identity', { nickname: name, id })
    identify()

    function on(event, handler) {
      socket.on(event, (...args) => {
        if (args.length !== handler.length) return socket.emit('error', 'Invalid event payload.')
        try {
          handler(...args)
        } catch (err) {
          socket.emit('error', err.message)
        }
      })
    }

    function enter(result, event) {
      const { code, count, duplicate } = result
      socket.join(code)
      socket.emit(event, { code, count, nickname: name })
      if (!duplicate) socket.to(code).emit('user_joined', { nickname: name, count })
    }

    function leave() {
      const result = rooms.leave(id)
      if (!result) return
      socket.leave(result.code)
      if (socket.connected) socket.emit('left')
      socket.to(result.code).emit('user_left', { nickname: name, count: result.count })
    }

    on('shuffle', () => {
      if (rooms.roomOf(id)) throw new Error('Leave the room to change your name.')
      name = nickname()
      identify()
    })
    on('create_room', () => {
      if (rooms.roomOf(id)) throw new Error('Leave your current room first.')
      if (!creations.has(ip)) {
        const times = []
        creations.set(ip, times)
        function expire() {
          const remaining = times.at(-1) + 60000 - Date.now()
          if (remaining > 0) setTimeout(expire, remaining).unref()
          else creations.delete(ip)
        }
        setTimeout(expire, 60000).unref()
      }
      if (!allowed(creations.get(ip), createLimit, 60000))
        throw new Error('Too many rooms created. Try again in a minute.')
      enter(rooms.create(id), 'room_created')
    })
    on('join_room', (code) => enter(rooms.join(code, id), 'joined'))
    on('send_message', (text) => {
      const code = rooms.roomOf(id)
      if (!code) throw new Error('Join a room first.')
      if (typeof text !== 'string' || text.length > 1000 || !text.trim())
        throw new Error('Enter a message between 1 and 1000 characters.')
      if (!allowed(sent, 5, 1000)) throw new Error('Slow down. Send up to 5 messages per second.')
      io.to(code).emit('message', { id, nickname: name, text: text.trim(), time: Date.now() })
    })
    on('leave_room', leave)
    socket.on('disconnect', leave)
  })
}
