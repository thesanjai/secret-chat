import { loadEnvFile } from 'node:process'
import { fileURLToPath } from 'node:url'

try {
  loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)))
} catch (err) {
  if (err.code !== 'ENOENT') throw err
}

function positive(key, fallback) {
  const n = Number(process.env[key] ?? fallback)
  if (!Number.isSafeInteger(n) || n < 1) throw new Error('Invalid ' + key)
  return n
}

export const config = {
  port: positive('PORT', 3100),
  maxRoomSize: positive('MAX_ROOM_SIZE', 50),
  createLimit: positive('CREATE_LIMIT_PER_MINUTE', 10),
  origins: (
    process.env.CORS_ORIGINS ?? 'http://localhost:5173,http://localhost:4173,http://127.0.0.1:5173'
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
}
