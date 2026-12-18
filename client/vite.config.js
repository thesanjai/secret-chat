import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const port = loadEnv(mode, '..', '').PORT || 3100
  const proxy = { '/socket.io': { target: 'http://localhost:' + port, ws: true } }
  return {
    base: process.env.VITE_BASE_PATH || '/',
    plugins: [react()],
    server: { proxy },
    preview: { proxy },
  }
})
