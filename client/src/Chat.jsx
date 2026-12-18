import React, { useState, useEffect, useRef } from 'react'
import { Check, Copy, LogOut, SendHorizontal, Share2, ShieldCheck, Users } from 'lucide-react'

function RoomTools({ code }) {
  const [status, setStatus] = useState('')
  useEffect(() => {
    if (!status) return
    const timer = setTimeout(() => setStatus(''), 2300)
    return () => clearTimeout(timer)
  }, [status])
  async function share(link) {
    const value = link ? location.origin + location.pathname + '#' + code : code
    try {
      if (link && navigator.share)
        return await navigator.share({ title: 'Secret Chat', url: value })
      await navigator.clipboard.writeText(value)
      setStatus(link ? 'Link copied' : 'Code copied')
    } catch (e) {
      if (e.name !== 'AbortError') window.prompt('Copy manually', value)
    }
  }
  return (
    <div className="tools">
      <b>{code}</b>
      <button aria-label="Copy code" title="Copy code" onClick={() => share(false)}>
        {status === 'Code copied' ? <Check /> : <Copy />}
      </button>
      <button aria-label="Share room" title="Share room link" onClick={() => share(true)}>
        <Share2 />
      </button>
      {status && <small role="status">{status}</small>}
    </div>
  )
}

export default function Chat({ room, identity, messages, error, emit }) {
  const [draft, setDraft] = useState('')
  const list = useRef()
  const input = useRef()
  useEffect(() => {
    list.current.scrollTop = list.current.scrollHeight
  }, [messages])
  function send(e) {
    e.preventDefault()
    if (!draft.trim()) return
    emit('send_message', draft)
    setDraft('')
    input.current.focus()
  }
  return (
    <main className="chat">
      <div className="roomHeader">
        <RoomTools code={room.code} />
        <span className="count" aria-label={room.count + ' participants online'}>
          <Users size={18} />
          {room.count}
          <span>online</span>
        </span>
        <button className="leave" onClick={() => emit('leave_room')}>
          <LogOut size={17} />
          Leave
        </button>
      </div>
      <div className="notice">
        <ShieldCheck size={16} />
        Messages are not stored
      </div>
      <section className="list" ref={list} role="log">
        <div className="system">You joined as {identity.nickname}</div>
        {messages.length === 0 && (
          <div className="empty">
            <img alt="" src={import.meta.env.BASE_URL + 'friends.svg'} />
            <strong>{room.count === 1 ? 'Waiting for others' : 'Start the conversation'}</strong>
            <p>
              {room.count === 1
                ? 'Share the room code or link to invite someone.'
                : 'Send the first message below.'}
            </p>
          </div>
        )}
        {messages.map((m, i) =>
          m.system ? (
            <div className="system" key={i}>
              {m.system}
            </div>
          ) : (
            <article className={m.id === identity.id ? 'own' : ''} key={i}>
              <small>
                {m.id === identity.id ? 'You' : m.nickname}{' '}
                <time>
                  {new Date(m.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </time>
              </small>
              <div>{m.text}</div>
            </article>
          ),
        )}
      </section>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <form className="composer" onSubmit={send}>
        <input
          ref={input}
          maxLength={1000}
          autoComplete="off"
          aria-label="Message"
          placeholder="Type a message…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button className="primary" aria-label="Send" disabled={!draft.trim()}>
          <SendHorizontal size={20} />
        </button>
      </form>
    </main>
  )
}
