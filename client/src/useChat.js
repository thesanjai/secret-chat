import { useEffect, useState } from 'react'
import { io } from 'socket.io-client'

const endpoint = import.meta.env.VITE_SOCKET_URL
const unconfigured = import.meta.env.BASE_URL !== '/' && !endpoint
const socket = io(endpoint || undefined, { autoConnect: false, transports: ['websocket'] })

export function useChat() {
  const [identity, setIdentity] = useState(null)
  const [room, setRoom] = useState(null)
  const [messages, setMessages] = useState([])
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (unconfigured) return
    function reset() {
      setIdentity(null)
      setRoom(null)
      setMessages([])
      setPending(false)
      setError('')
    }
    function enter(data) {
      setRoom(data)
      setPending(false)
      setError('')
      history.replaceState(null, '', location.pathname)
    }
    const append = (message) => setMessages((prev) => [...prev, message])
    const change =
      (action) =>
      ({ count, ...member }) => {
        setRoom(
          (prev) =>
            prev && {
              ...prev,
              count,
              members:
                action === 'joined'
                  ? [...(prev.members || []), member]
                  : (prev.members || []).filter((p) => p.id !== member.id),
            },
        )
        append({ system: member.nickname + ' ' + action, color: member.color })
      }
    socket.on('identity', setIdentity)
    socket.on('disconnect', reset)
    socket.on('left', () => {
      setMessages([])
      setPending(false)
      setError('')
    })
    socket.on('room_created', enter)
    socket.on('joined', enter)
    socket.on('message', append)
    socket.on('reaction', ({ mid, id, emoji }) =>
      setMessages((prev) =>
        prev.map((m) => {
          if (m.mid !== mid) return m
          const reactions = { ...m.reactions }
          if (reactions[id] === emoji) delete reactions[id]
          else reactions[id] = emoji
          return { ...m, reactions }
        }),
      ),
    )
    socket.on('user_joined', change('joined'))
    socket.on('user_left', change('left'))
    socket.on('error', (message) => {
      setError(message)
      setPending(false)
    })
    const close = () => socket.disconnect()
    const open = () => socket.connect()
    window.addEventListener('pagehide', close)
    window.addEventListener('pageshow', open)
    open()
    return () => {
      window.removeEventListener('pagehide', close)
      window.removeEventListener('pageshow', open)
      socket.off()
      close()
    }
  }, [])

  function emit(event, ...args) {
    if (!socket.connected || !identity || pending) return
    setError('')
    if (event === 'create_room' || event === 'join_room') setPending(true)
    socket.emit(event, ...args)
    if (event === 'leave_room') {
      setRoom(null)
      setMessages([])
      setPending(true)
    }
  }
  return { unconfigured, identity, room, messages, error, setError, pending, emit }
}
