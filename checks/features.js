import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser = await chromium.launch()
try {
  const a = await browser.newPage({ viewport: { width: 1440, height: 850 } })
  const b = await browser.newPage({ viewport: { width: 375, height: 720 }, hasTouch: true })
  const url = process.env.APP_URL || 'http://localhost:5173'
  const button = (p, name) => p.getByRole('button', { name, exact: true })
  for (const p of [a, b]) {
    p.setDefaultTimeout(12000)
    p.on('pageerror', (e) => console.error(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') console.log(m.text().slice(0, 140))
    })
    await p.goto(url)
  }
  await a.getByLabel('Display name').fill('River')
  await button(a, 'Create room').click()
  const code = await a.locator('.tools b').innerText()
  await b.getByLabel('Display name').fill('Blue Sky')
  await b.getByLabel('Room code').fill(code)
  await button(b, 'Join room').click()
  await a.getByText('Blue Sky joined').waitFor()
  const input = (p) => p.getByLabel('Message', { exact: true })
  await input(a).fill('@Bl')
  await button(a, '@Blue Sky').click()
  assert.equal(await input(a).inputValue(), '@Blue Sky ')
  await input(a).pressSequentially('hello @all')
  await button(a, 'Send').click()
  await b.locator('mark.direct').nth(1).waitFor()
  await button(b, 'React').click()
  await button(b, '🔥').click()
  await a.locator('.badges button').waitFor()
  await a.locator('.badges button').click()
  await b.getByText('🔥 2').waitFor()
  await b.locator('.badges button').click()
  await a.getByText('🔥 1').waitFor()
  const box = await b.locator('.bubble').boundingBox()
  await b.mouse.move(box.x + 15, box.y + 10)
  await b.mouse.down()
  await b.mouse.move(box.x + 90, box.y + 10, { steps: 8 })
  await b.mouse.up()
  await b.locator('.pending .quote').waitFor()
  await input(b).fill('replying')
  await button(b, 'Send').click()
  await a.locator('article .quote').waitFor()
  const colors = await a
    .locator('article > small')
    .evaluateAll((nodes) => nodes.map((n) => getComputedStyle(n).color))
  assert.notEqual(colors[0], colors[1])
  console.log('Names, colors, mentions, reactions and drag reply passed')
  const sample = await browser.newPage({ viewport: { width: 250, height: 130 } })
  await sample.setContent('<h1>Preview test</h1>')
  const files = [
    ['note.txt', 'text/plain', Buffer.from('text preview')],
    ['test.png', 'image/png', await sample.screenshot()],
    ['test.pdf', 'application/pdf', await sample.pdf()],
  ]
  for (const [name, mimeType, buffer] of files) {
    await a.locator('input[type=file]').setInputFiles({ name, mimeType, buffer })
    await button(a, 'Send').click()
    await b.locator('.fileCard').filter({ hasText: name }).click()
    await b.locator(name.endsWith('txt') ? 'dialog pre' : 'dialog canvas:visible').waitFor()
    const received = b.waitForEvent('download')
    await button(b, 'Download').click()
    const download = await received
    assert.equal(download.suggestedFilename(), name)
    assert.deepEqual(await readFile(await download.path()), buffer)
    await button(b, 'Close preview').click()
    console.log(name, 'preview and byte-for-byte download passed')
  }
  for (const page of [a, b]) {
    assert.ok(await page.locator('.list').evaluate((e) => e.scrollWidth <= e.clientWidth))
    if (process.env.SNAP)
      await page.screenshot({ path: '/tmp/chat-' + page.viewportSize().width + '.png' })
  }
  await button(b, 'Leave').click()
  await a.getByText('Blue Sky left').waitFor()
  await b.getByLabel('Room code').fill(code)
  await button(b, 'Join room').click()
  await b.locator('.tools').waitFor()
  assert.equal(await b.locator('article').count(), 0)
  await button(a, 'Leave').click()
  await button(b, 'Leave').click()
  console.log('Rejoined without file or message history')
} finally {
  await browser.close()
}
