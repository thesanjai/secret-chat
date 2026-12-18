import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RoomManager } from '../roomManager.js'

test('generated codes are numeric, six digits and unique', () => {
  const rooms = new RoomManager()
  const codes = new Set()
  for (let id = 0; id < 100; id++) {
    const { code, count } = rooms.create(String(id))
    assert.match(code, /^[1-9]\d{5}$/)
    assert.equal(count, 1)
    codes.add(code)
  }
  assert.equal(codes.size, 100)
})

test('collisions retry for both occupied and empty rooms until expiry frees the code', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const sequence = [123456, 123456, 654321, 123456, 999999, 123456]
  const rooms = new RoomManager(50, () => sequence.shift())
  assert.equal(rooms.create('a').code, '123456')
  assert.equal(rooms.create('b').code, '654321')
  rooms.leave('a')
  assert.equal(rooms.create('c').code, '999999')
  t.mock.timers.tick(300000)
  assert.equal(rooms.create('d').code, '123456')
})

test('joining is idempotent, respects capacity, and prevents double membership', () => {
  const rooms = new RoomManager(2)
  const { code } = rooms.create('a')
  assert.deepEqual(rooms.join(code, 'b'), { code, count: 2 })
  assert.deepEqual(rooms.join(code, 'b'), { code, count: 2, duplicate: true })
  assert.throws(() => rooms.join(code, 'c'), /full/)
  assert.throws(() => rooms.create('b'), /Leave/)
  const second = rooms.create('c')
  assert.throws(() => rooms.join(second.code, 'a'), /Leave/)
  assert.deepEqual(rooms.leave('a'), { code, count: 1 })
  assert.equal(rooms.leave('a'), undefined)
  assert.equal(rooms.roomOf('a'), undefined)
  assert.equal(rooms.join(second.code, 'a').count, 2)
})

test('invalid and nonexistent room codes are rejected distinctly', () => {
  const rooms = new RoomManager()
  for (const code of [
    null,
    undefined,
    123456,
    {},
    ['123456'],
    '',
    '12345',
    '1234567',
    '12345a',
    '123456\n',
  ]) {
    assert.throws(() => rooms.join(code, 'id'), /6-digit/)
  }
  assert.throws(() => rooms.join('123456', 'id'), /not found/)
})

test('five minutes starts at last leave and restarts after re-entry', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const rooms = new RoomManager()
  const { code } = rooms.create('a')
  rooms.join(code, 'b')
  rooms.leave('a')
  t.mock.timers.tick(600000)
  assert.equal(rooms.has(code), true)
  rooms.leave('b')
  t.mock.timers.tick(299999)
  assert.equal(rooms.join(code, 'c').count, 1)
  t.mock.timers.tick(1)
  assert.equal(rooms.has(code), true)
  rooms.leave('c')
  t.mock.timers.tick(299999)
  assert.equal(rooms.has(code), true)
  t.mock.timers.tick(1)
  assert.equal(rooms.has(code), false)
})
