import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const browser = await chromium.launch()
try {
  const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })
  const a = await context.newPage()
  const b = await context.newPage()
  const url = process.env.APP_URL || 'http://localhost:5173'
  const button = (page, name) => page.getByRole('button', { name, exact: true })
  const join = async (page) => {
    await page.getByLabel('Room code').fill(code)
    await button(page, 'Join room').click()
  }
  async function send(page, other, text) {
    await page.getByLabel('Message', { exact: true }).fill(text)
    await button(page, 'Send').click()
    await other.getByText(text, { exact: true }).waitFor()
  }
  await Promise.all([a.goto(url), b.goto(url)])
  await b.setViewportSize({ width: 375, height: 720 })
  await b.getByLabel('Room code').fill('123')
  await button(b, 'Join room').click()
  await b.getByText(/Enter a 6-digit/).waitFor()
  await button(a, 'Create room').click()
  const code = await a.locator('.tools b').innerText()
  assert.match(code, /^\d{6}$/)
  assert.ok(await button(a, 'Send').isDisabled())
  await button(a, 'Copy code').click()
  await a.getByText('Code copied').waitFor()
  assert.equal(await a.evaluate(() => navigator.clipboard.readText()), code)
  await button(a, 'Share room').click()
  await a.getByText('Link copied').waitFor()
  const link = await a.evaluate(() => navigator.clipboard.readText())
  assert.equal(link, new URL('#' + code, url).href)
  await b.goto(link)
  await b.waitForFunction(
    (expected) => document.querySelector('.digits input')?.value === expected,
    code,
  )
  assert.equal(await b.getByLabel('Room code').inputValue(), code)
  await send(a, a, 'before arrival')
  await button(b, 'Join room').click()
  await a.getByText(/2\s*online/).waitFor()
  assert.equal(await b.locator('article').count(), 0)
  await send(a, b, '<strong>plain text</strong>')
  await send(b, a, 'reply')
  await b.locator('article.own').waitFor()
  assert.equal(await b.locator('article.own').count(), 1)
  assert.equal(await b.locator('article strong').count(), 0)
  await b.reload()
  await b.getByText('Connected', { exact: true }).waitFor()
  await a.getByText(/1\s*online/).waitFor()
  await join(b)
  await b.locator('.tools').waitFor()
  assert.equal(await b.locator('article').count(), 0)
  await send(b, a, 'after reconnect')
  await button(a, 'Leave').click()
  await b.getByText(/1\s*online/).waitFor()
  await button(b, 'Leave').click()
  await button(b, 'Create room').waitFor()
  const start = Date.now()
  console.log('Two tabs exchanged messages and left', new Date().toISOString())
  if (process.env.WAIT_FOR_CLEANUP === '1') {
    await new Promise((resolve) => setTimeout(resolve, 301000))
    await join(b)
    await b.getByText(/Room not found/).waitFor()
    console.log('Expired code rejected after', Date.now() - start, 'ms')
  }
} finally {
  await browser.close()
}
