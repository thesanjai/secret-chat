import React, { useState, useEffect } from 'react'
import { ArrowRight, Plus, Shuffle, UserRoundX, History, VenetianMask } from 'lucide-react'

function inviteCode() {
  return /^#\d{6}$/.test(location.hash) ? location.hash.slice(1) : ''
}

export default function Home({ identity, error, pending, emit, setError, unconfigured }) {
  const [name, setName] = useState('')
  const [code, setCode] = useState(inviteCode)
  useEffect(() => {
    const update = () => {
      setCode(inviteCode())
      setError('')
    }
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [setError])
  const [cursor, setCursor] = useState(0)
  function trackCursor(e) {
    setCursor(Math.min(5, e.target.selectionStart))
  }
  const [focus, setFocus] = useState(false)
  const disabled = !identity || pending
  function join(e) {
    e.preventDefault()
    if (!/^\d{6}$/.test(code)) return setError('Enter a 6-digit room code.')
    emit('join_room', code, ...(name.trim() ? [name.trim()] : []))
  }
  return (
    <>
      <main className="home">
        <section className="intro">
          <h1>
            Talk freely.
            <br />
            <span>Leave no trace.</span>
          </h1>
          <p>
            Create or join an anonymous chat room.
            <br />
            No accounts, no saved messages.
          </p>
          <img className="friends" alt="" src={import.meta.env.BASE_URL + 'friends.svg'} />
        </section>
        <form className="card" onSubmit={join}>
          <div className="profile">
            <img src={import.meta.env.BASE_URL + 'avatar.svg'} alt="" />
            <div>
              <small>Anonymous nickname</small>
              <strong>
                {identity?.nickname || (unconfigured ? 'Unavailable' : 'Connecting…')}
              </strong>
            </div>
            <button
              type="button"
              className="icon"
              aria-label="Shuffle nickname"
              title="Shuffle nickname"
              disabled={disabled}
              onClick={() => {
                setName('')
                emit('shuffle')
              }}
            >
              <Shuffle size={19} />
            </button>
          </div>
          <input
            className="displayName"
            aria-label="Display name"
            autoComplete="off"
            placeholder="Your name (optional)"
            maxLength={24}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button
            className="wide primary"
            type="button"
            disabled={disabled}
            onClick={() => emit('create_room', ...(name.trim() ? [name.trim()] : []))}
          >
            <Plus size={21} />
            Create room
          </button>
          <div className="divider">or join with a code</div>
          <label className="digits">
            {Array.from({ length: 6 }, (_, i) => (
              <span aria-hidden key={i} className={focus && i === cursor ? 'active' : ''}>
                {code[i] || <i />}
              </span>
            ))}
            <input
              aria-label="Room code"
              autoComplete="off"
              inputMode="numeric"
              value={code}
              maxLength={6}
              onFocus={(e) => {
                setFocus(true)
                trackCursor(e)
              }}
              onSelect={trackCursor}
              onClick={(e) => {
                const input = e.currentTarget
                const { left, width } = input.getBoundingClientRect()
                const digit = Math.min(5, Math.max(0, Math.floor((6 * (e.clientX - left)) / width)))
                input.setSelectionRange(digit, digit + 1)
                trackCursor(e)
              }}
              onBlur={() => setFocus(false)}
              onChange={(e) => {
                trackCursor(e)
                const value = e.target.value
                setError(/\D/.test(value) ? 'Room codes contain digits only.' : '')
                setCode(value.replace(/\D/g, ''))
              }}
            />
          </label>
          <button className="wide secondary" disabled={disabled}>
            Join room
            <ArrowRight size={19} />
          </button>
          {unconfigured && <p role="status">Chat is offline until the room server is connected.</p>}
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
        </form>
      </main>
      <footer>
        <span>
          <UserRoundX />
          No sign-up
        </span>
        <span>
          <VenetianMask />
          Anonymous
        </span>
        <span>
          <History />
          No chat history
        </span>
      </footer>
    </>
  )
}
