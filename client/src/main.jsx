import React from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/manrope'
import './style.css'
import { useChat } from './useChat'
import Home from './Home'
import Chat from './Chat'

function App() {
  const chat = useChat()
  const connected = !!chat.identity
  return (
    <div className={chat.room ? 'shell chatting' : 'shell'}>
      <header>
        <div className="brand">
          <img src={import.meta.env.BASE_URL + 'logo.svg'} alt="" />
          Secret Chat
        </div>
        <div className={'status' + (connected ? '' : ' offline')}>
          <i />
          {connected ? 'Connected' : chat.unconfigured ? 'Offline' : 'Connecting…'}
        </div>
      </header>
      {chat.room ? <Chat {...chat} /> : <Home {...chat} />}
    </div>
  )
}
createRoot(document.getElementById('root')).render(<App />)
