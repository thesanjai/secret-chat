import React, { useState, useEffect, useRef, useLayoutEffect } from 'react'
import Message, { Quote, color } from './Message'
import Viewer from './Viewer'
import {
  Paperclip,
  X,
  AtSign,
  Check,
  Copy,
  LogOut,
  SendHorizontal,
  Share2,
  ShieldCheck,
  Users,
} from 'lucide-react'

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

export default function Chat({ room, identity, messages, error, emit, setError }) {
  const [draft, setDraft] = useState('')
  const [replyTo, setReply] = useState(null)
  const [picker, setPicker] = useState(null)
  const [preview, setPreview] = useState(null)
  const [file, setFile] = useState(null)
  const [cursor, setCursor] = useState(null)
  const [selected, select] = useState(0)
  const list = useRef()
  const input = useRef()
  const upload = useRef()
  const caret = useRef(null)
  useLayoutEffect(() => {
    if (caret.current === null) return
    input.current.focus()
    input.current.setSelectionRange(caret.current, caret.current)
    caret.current = null
  }, [draft, cursor])
  const byId = new Map(messages.filter((m) => m.mid).map((m) => [m.mid, m]))
  const match = cursor === null ? null : draft.slice(0, cursor).match(/(?:^|\s)@([^@]{0,28})$/u)
  const options = match
    ? [{ nickname: 'all', id: 'all' }, ...(room.members || [])].filter((m) =>
        m.nickname.toLowerCase().startsWith(match[1].toLowerCase()),
      )
    : []
  useEffect(() => {
    list.current.scrollTop = list.current.scrollHeight
  }, [messages.length])
  useEffect(() => {
    if (picker) document.getElementById('m-' + picker)?.scrollIntoView({ block: 'nearest' })
  }, [picker])
  const reply = (m) => {
    setReply(m)
    setPicker(null)
    input.current.focus()
  }
  function react(mid, emoji) {
    emit('react', mid, emoji)
    setPicker(null)
  }
  function insert(person) {
    const end = cursor ?? input.current.selectionStart
    const first = draft.slice(0, person ? end - match[1].length - 1 : end)
    const prefix =
      first + (first && !/\s$/.test(first) ? ' ' : '') + '@' + (person ? person.nickname + ' ' : '')
    const next = prefix + draft.slice(end)
    if (next.length > 1000) return setError('Messages can contain up to 1000 characters.')
    setDraft(next)
    setCursor(person ? null : prefix.length)
    select(0)
    caret.current = prefix.length
  }
  function attach(e) {
    const chosen = e.target.files[0]
    e.target.value = ''
    if (!chosen) return
    if (
      !chosen.size ||
      chosen.size > 5 * 1024 * 1024 ||
      chosen.name.length > 120 ||
      !/\.(png|jpe?g|webp|pdf|txt|csv|md)$/i.test(chosen.name)
    )
      return setError('Use JPG, PNG, WebP, PDF, TXT, CSV or MD up to 5 MB.')
    setError('')
    setFile(chosen)
  }
  function send(e) {
    e.preventDefault()
    if (!draft.trim() && !file) return
    if (file) emit('send_file', file.name, file, draft, replyTo?.mid || null)
    else if (replyTo) emit('send_message', draft, replyTo.mid)
    else emit('send_message', draft)
    setDraft('')
    setReply(null)
    setFile(null)
    setPicker(null)
    setCursor(null)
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
        <div className="system">You joined as {room.nickname}</div>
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
            <div className="system" style={{ color: color(m.color) }} key={i}>
              {m.system}
            </div>
          ) : (
            <Message
              key={m.mid || i}
              m={m}
              me={identity.id}
              parent={byId.get(m.replyTo)}
              reply={reply}
              react={react}
              open={setPreview}
              picking={picker === m.mid}
              toggle={() => setPicker(picker === m.mid ? null : m.mid)}
            />
          ),
        )}
      </section>
      {preview && <Viewer file={preview} close={() => setPreview(null)} />}
      {replyTo && (
        <section className="pending">
          <div className="quote">
            <Quote message={replyTo} />
          </div>
          <button aria-label="Cancel reply" onClick={() => setReply(null)}>
            <X size={18} />
          </button>
        </section>
      )}
      {file && (
        <section className="pending">
          <span>
            <b>{file.name}</b> · View only in chat. Recipients can still capture or save a copy.
          </span>
          <button aria-label="Remove file" onClick={() => setFile(null)}>
            <X size={18} />
          </button>
        </section>
      )}
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <form className="composer" onSubmit={send}>
        {!!options.length && (
          <section className="suggestions">
            {options.map((person, i) => (
              <button
                type="button"
                key={person.id}
                style={{ color: color(person.color) }}
                className={i === selected ? 'selected' : ''}
                onClick={() => insert(person)}
              >
                @{person.nickname}
              </button>
            ))}
          </section>
        )}
        <input
          hidden
          type="file"
          ref={upload}
          onChange={attach}
          aria-label="Choose file"
          accept=".jpg,.jpeg,.png,.webp,.pdf,.txt,.csv,.md"
        />
        <button
          type="button"
          aria-label="Attach photo or file"
          title="Photos, PDF or text · up to 5 MB"
          onClick={() => upload.current.click()}
        >
          <Paperclip size={20} />
        </button>
        <button type="button" aria-label="Mention someone" onClick={() => insert(null)}>
          <AtSign size={19} />
        </button>
        <input
          ref={input}
          maxLength={1000}
          autoComplete="off"
          aria-label="Message"
          placeholder="Type a message…"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value)
            setCursor(e.target.selectionStart)
            select(0)
          }}
          onClick={(e) => {
            setCursor(e.target.selectionStart)
            setPicker(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setCursor(null)
              setPicker(null)
              return
            }
            if (!options.length || e.nativeEvent.isComposing) return
            if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
              e.preventDefault()
              const index =
                (selected + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length
              select(index)
              e.currentTarget.form
                .querySelectorAll('.suggestions button')
                [index].scrollIntoView({ block: 'nearest' })
            }
            if (
              e.key === 'Tab' ||
              (e.key === 'Enter' &&
                options[selected]?.nickname.toLowerCase() !== match[1].toLowerCase())
            ) {
              e.preventDefault()
              insert(options[selected] || options[0])
            }
          }}
        />
        <button className="primary" aria-label="Send" disabled={!draft.trim() && !file}>
          <SendHorizontal size={20} />
        </button>
      </form>
    </main>
  )
}
