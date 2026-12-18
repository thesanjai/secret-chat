export const reactions = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '🎉']
export const validId = (value) =>
  typeof value === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value)

export function displayName(value, fallback) {
  if (value === undefined || value === '') return fallback
  if (typeof value !== 'string') throw new Error('Invalid name payload.')
  if (value.length > 24 || !/^[\p{L}\p{M}\p{N} _-]+$/u.test(value))
    throw new Error('Use up to 24 letters, numbers, spaces, underscores or hyphens.')
  const name = value.normalize().trim().replace(/ +/g, ' ')
  if (/^(all|you)$/i.test(name)) throw new Error('That name is reserved. Pick another name.')
  return name || fallback
}

export function validateFile(name, bytes) {
  if (
    typeof name !== 'string' ||
    !/^[^\x00-\x1f/\\\u202a-\u202e\u2066-\u2069]{1,120}$/u.test(name) ||
    !Buffer.isBuffer(bytes) ||
    !bytes.length ||
    bytes.length > 5 * 1024 * 1024
  )
    throw new Error('Choose a non-empty file up to 5 MB with a short filename.')
  const magic = bytes.subarray(0, 12).toString('hex')
  let type
  if (/\.png$/i.test(name) && magic.startsWith('89504e470d0a1a0a')) type = 'image/png'
  if (/\.jpe?g$/i.test(name) && magic.startsWith('ffd8ff')) type = 'image/jpeg'
  if (/\.webp$/i.test(name) && /^52494646.{8}57454250/.test(magic)) type = 'image/webp'
  if (/\.pdf$/i.test(name) && magic.startsWith('255044462d')) type = 'application/pdf'
  if (/\.(txt|csv|md)$/i.test(name) && !bytes.includes(0)) type = 'text/plain'
  if (!type) throw new Error('Choose a valid JPG, PNG, WebP, PDF, TXT, CSV or Markdown file.')
  return { name, type, bytes }
}

// Match the longest current name first, including nicknames containing spaces.
export function mentions(text, members) {
  const people = [{ id: 'all', nickname: 'all' }, ...members].sort(
    (a, b) => b.nickname.length - a.nickname.length,
  )
  const pattern = new RegExp(
    '(?<![\\p{L}\\p{N}_])@(' + people.map((p) => p.nickname).join('|') + ')(?![\\p{L}\\p{N}_-])',
    'giu',
  )
  return Array.from(text.matchAll(pattern), (match) => ({
    start: match.index,
    end: match.index + match[0].length,
    id: people.find((p) => p.nickname.toLowerCase() === match[1].toLowerCase())?.id,
  }))
}
