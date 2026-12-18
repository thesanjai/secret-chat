import { displayName, mentions, reactions, validId, validateFile } from './content.js'
import { randomInt, randomUUID } from 'node:crypto'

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
    const uploads = []
    const reacts = []
    let name = nickname()
    const roster = (code) =>
      Array.from(
        io.sockets.adapter.rooms.get(code) || [],
        (key) => io.sockets.sockets.get(key)?.data.member,
      ).filter(Boolean)
    const identify = () => socket.emit('identity', { nickname: name, id })
    identify()

    function on(event, handler, optional = false) {
      socket.on(event, (...args) => {
        if (args.length !== handler.length && !(optional && args.length === handler.length - 1))
          return socket.emit('error', 'Invalid event payload.')
        try {
          handler(...args)
        } catch (err) {
          socket.emit('error', err.message)
        }
      })
    }

    function enter(result, event, requested) {
      const { code, count, duplicate } = result
      if (!duplicate) {
        const others = roster(code)
        const used = new Set(others.map((m) => m.nickname.toLowerCase()))
        let candidate = requested
        for (let n = 2; used.has(candidate.toLowerCase()); n++) candidate = requested + ' ' + n
        let color = 0
        while (others.some((person) => person.color === color)) color++
        socket.data.member = { id, nickname: candidate, color }
        socket.join(code)
      }
      const member = socket.data.member
      socket.emit(event, { code, count, nickname: member.nickname, members: roster(code) })
      if (!duplicate) socket.to(code).emit('user_joined', { ...member, count })
    }

    function leave() {
      const result = rooms.leave(id)
      if (!result) return
      socket.leave(result.code)
      if (socket.connected) socket.emit('left')
      socket.to(result.code).emit('user_left', { ...socket.data.member, count: result.count })
      delete socket.data.member
    }

    on('shuffle', () => {
      if (rooms.roomOf(id)) throw new Error('Leave the room to change your name.')
      name = nickname()
      identify()
    })
    on(
      'create_room',
      (value) => {
        const requested = displayName(value, name)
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
        enter(rooms.create(id), 'room_created', requested)
      },
      true,
    )
    on(
      'join_room',
      (code, value) => {
        const requested = displayName(value, name)
        enter(rooms.join(code, id), 'joined', requested)
      },
      true,
    )

    function broadcast(text, replyTo, file) {
      const code = rooms.roomOf(id)
      if (!code) throw new Error('Join a room first.')
      if (typeof text !== 'string' || text.length > 1000 || (!file && !text.trim()))
        throw new Error('Enter a message between 1 and 1000 characters.')
      if (replyTo != null && !validId(replyTo)) throw new Error('Invalid reply payload.')
      if (!allowed(sent, 5, 1000)) throw new Error('Slow down. Send up to 5 messages per second.')
      text = text.trim()
      io.to(code).emit('message', {
        ...socket.data.member,
        mid: randomUUID(),
        text,
        time: Date.now(),
        mentions: text.includes('@') ? mentions(text, roster(code)) : [],
        replyTo,
        file,
      })
    }
    on('send_message', (text, replyTo) => broadcast(text, replyTo), true)
    on('send_file', (filename, bytes, text, replyTo) => {
      if (!rooms.roomOf(id)) throw new Error('Join a room first.')
      if (!allowed(uploads, 3, 30000)) throw new Error('Up to 3 files every 30 seconds.')
      broadcast(text, replyTo, validateFile(filename, bytes))
    })
    on('react', (mid, emoji) => {
      const code = rooms.roomOf(id)
      if (!code || !validId(mid) || !reactions.includes(emoji)) throw new Error('Invalid reaction.')
      if (!allowed(reacts, 5, 1000)) throw new Error('Too many reactions. Try again shortly.')
      io.to(code).emit('reaction', { mid, emoji, id })
    })
    on('leave_room', leave)
    socket.on('disconnect', leave)
  })
}
