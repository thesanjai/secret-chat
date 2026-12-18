import { randomInt } from 'node:crypto'

export const EMPTY_TTL = 5 * 60_000
export const validCode = (code) => typeof code === 'string' && /^[0-9]{6}$/.test(code)

export class RoomManager {
  #rooms = new Map()
  #memberships = new Map()

  constructor(maxSize = 50, generate = () => randomInt(100000, 1000000)) {
    this.maxSize = maxSize
    this.generate = generate
  }

  has(code) {
    return this.#rooms.has(code)
  }
  roomOf(id) {
    return this.#memberships.get(id)
  }

  create(id) {
    if (this.roomOf(id)) throw new Error('Leave your current room first.')
    if (this.#rooms.size >= 900000) throw new Error('No room codes available.')
    let code
    do {
      code = String(this.generate())
    } while (this.has(code))
    this.#rooms.set(code, { members: new Set(), timer: null })
    return this.join(code, id)
  }

  join(code, id) {
    if (!validCode(code)) throw new Error('Enter a 6-digit room code.')
    const room = this.#rooms.get(code)
    if (!room) throw new Error('Room not found. Check the code and try again.')
    if (room.members.has(id)) return { code, count: room.members.size, duplicate: true }
    if (this.roomOf(id)) throw new Error('Leave your current room first.')
    if (room.members.size >= this.maxSize) throw new Error('This room is full.')
    clearTimeout(room.timer)
    room.timer = null
    room.members.add(id)
    this.#memberships.set(id, code)
    return { code, count: room.members.size }
  }

  leave(id) {
    const code = this.roomOf(id)
    if (!code) return
    const room = this.#rooms.get(code)
    this.#memberships.delete(id)
    room.members.delete(id)
    if (!room.members.size) {
      room.timer = setTimeout(() => this.#rooms.delete(code), EMPTY_TTL)
      room.timer.unref()
    }
    return { code, count: room.members.size }
  }
}
