import React, { useRef, useState } from 'react'
import { Reply, SmilePlus, Image, FileText } from 'lucide-react'

export function color(slot = 0) {
  return 'hsl(' + ((slot * 137.508 + 165) % 360) + ' 85% 77%)'
}

export function Quote({ message }) {
  return message ? (
    <>
      <b>{message.nickname}</b>
      <span>{message.text || message.file?.name}</span>
    </>
  ) : (
    'Earlier message unavailable'
  )
}

function tagged(message, me) {
  let start = 0
  const parts = []
  for (const tag of message.mentions || []) {
    parts.push(message.text.slice(start, tag.start))
    parts.push(
      <mark key={tag.start} className={tag.id === me || tag.id === 'all' ? 'direct' : ''}>
        {message.text.slice(tag.start, tag.end)}
      </mark>,
    )
    start = tag.end
  }
  return [...parts, message.text.slice(start)]
}

export default function Message({ m, me, parent, reply, react, open, picking, toggle }) {
  const start = useRef(null)
  const [offset, move] = useState(0)
  const own = m.id === me
  const reactions = Object.values(m.reactions || {})
  const FileIcon = m.file?.type.startsWith('image/') ? Image : FileText
  function finish(e) {
    if (start.current == null) return
    if (Math.abs(e.clientX - start.current) > 48) reply(m)
    start.current = null
    move(0)
  }
  return (
    <article id={'m-' + m.mid} className={own ? 'own' : ''}>
      <small style={{ color: color(m.color) }}>
        {m.nickname}
        {own ? ' (you)' : ''}
        <time>
          {new Date(m.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </time>
      </small>
      <section className="line">
        <div
          className="bubble"
          style={{ transform: 'translateX(' + offset + 'px)' }}
          onPointerDown={(e) => {
            if (e.button !== 0 || e.target.closest('button')) return
            start.current = e.clientX
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (start.current != null) move(Math.max(-66, Math.min(66, e.clientX - start.current)))
          }}
          onPointerCancel={() => {
            start.current = null
            move(0)
          }}
          onPointerUp={finish}
        >
          {m.replyTo && (
            <button
              className="quote"
              disabled={!parent}
              onClick={() => {
                const target = document.getElementById('m-' + m.replyTo)
                target?.scrollIntoView({ block: 'center', behavior: 'smooth' })
                target?.animate([{ opacity: 0.3 }, { opacity: 1 }], 800)
              }}
            >
              <Quote message={parent} />
            </button>
          )}
          {m.file && (
            <button className="fileCard" onClick={() => open(m.file)}>
              <FileIcon size={23} />
              <span>
                {m.file.name}
                <small>View · {Math.ceil(m.file.bytes.byteLength / 1024)} KB</small>
              </span>
            </button>
          )}
          {tagged(m, me)}
        </div>
        <aside>
          <button aria-label="Reply" title="Reply or drag the message" onClick={() => reply(m)}>
            <Reply size={16} />
          </button>
          <button aria-label="React" aria-expanded={picking} onClick={toggle}>
            <SmilePlus size={16} />
          </button>
        </aside>
      </section>
      {picking && (
        <section className="picker">
          {['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '🎉'].map((emoji) => (
            <button key={emoji} onClick={() => react(m.mid, emoji)}>
              {emoji}
            </button>
          ))}
        </section>
      )}
      {!!reactions.length && (
        <section className="badges">
          {[...new Set(reactions)].map((emoji) => (
            <button
              key={emoji}
              aria-pressed={m.reactions[me] === emoji}
              onClick={() => react(m.mid, emoji)}
            >
              {emoji} {reactions.filter((r) => r === emoji).length}
            </button>
          ))}
        </section>
      )}
    </article>
  )
}
