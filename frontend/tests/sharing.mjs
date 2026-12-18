import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'

// Use the running Dispatch server. Each run creates a fresh room with synthetic data.
const url = new URL(process.env.TEST_URL || 'http://127.0.0.1:5173/')
assert.ok(
  ['http:', 'https:'].includes(url.protocol) && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname),
  'Set TEST_URL to the local Dispatch dev or preview server.',
)
url.hash = ''
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
const errors = []
const button = (scope, name) => scope.getByRole('button', { name, exact: true })
const message = (page, text) =>
  page.locator('.thread .post').filter({ has: page.getByText(text, { exact: true }) })

async function newSession() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  page.setDefaultTimeout(9000)
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  return page
}

try {
  const host = await newSession()
  const guest = await newSession()
  await host.addInitScript(() => localStorage.setItem('dispatch.offline', '1'))
  const privateText = 'Please keep my draft on this computer.'
  const roomWrites = []
  host.on('request', (req) => {
    if (req.url().endsWith('/api/dispatch/room') && req.method() !== 'GET') roomWrites.push(req.postData())
  })
  await host.goto(url.href)
  await button(host, 'Chat with Nova').click()
  await host.getByLabel('Message Nova').fill(privateText)
  await button(host, 'Send message').click()
  await host.locator('.reply-actions').waitFor()
  await button(host, 'Close direct chat').click()
  await button(host, 'Share').click()
  const share = host.getByRole('dialog')
  const name = 'Jamie Tester'
  await share.getByLabel('Name', { exact: true }).fill(name)
  await share.getByLabel('Role', { exact: true }).fill('Reviewer')
  await button(share, 'Add member').click()
  await share.locator('.ws-members').getByText(name, { exact: true }).waitFor()
  const owner = await share.getByLabel('Active member').locator('option:checked').textContent()
  await button(share, 'Create shared link').click()
  const link = await share.getByLabel('Workspace link').inputValue()
  assert.equal(new URL(link).origin, url.origin)
  assert.match(new URL(link).hash, /^#room=[a-f0-9]{48}$/)
  await button(share, 'Close').click()
  await guest.goto(link)
  await button(guest, 'Chat with Nova').click()
  assert.equal(await guest.locator('.dm-item').count(), 0)
  await button(guest, 'Close direct chat').click()
  await button(guest, 'Share').click()
  const guestDialog = guest.getByRole('dialog')
  assert.equal(await guestDialog.getByLabel('Workspace link').inputValue(), link)
  await guestDialog.getByLabel('Active member').selectOption({ label: name })
  await button(guestDialog, 'Close').click()

  await button(host, 'Team chat').click()
  await button(guest, 'Team chat').click()
  const question = 'Could you check the new opening hours?'
  await host.getByLabel('Message the team').fill(question)
  await button(host, 'Send message').click()
  const incoming = message(guest, question)
  await incoming.waitFor()
  assert.equal(await incoming.locator('.by strong').textContent(), owner)
  assert.equal(await button(incoming, 'Delete message').count(), 0)

  const upload = guest.locator('.composer input[type=file]')
  const payload = {
    name: 'review.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Sunday 09:00 to 14:00\n'),
  }
  await upload.setInputFiles(payload)
  await button(guest, 'Remove attachment').click()
  assert.ok(await button(guest, 'Send message').isDisabled())
  await upload.setInputFiles({ ...payload, buffer: Buffer.alloc(1024 * 1024 + 1) })
  await guest
    .getByRole('alert')
    .filter({ hasText: /up to 1 MB/ })
    .waitFor()
  await upload.setInputFiles(payload)
  await button(guest, 'Remove attachment').waitFor()
  const reply = 'Yes, the Sunday hours match.'
  await guest.getByLabel('Message the team').fill(reply)
  await button(guest, 'Send message').click()
  const received = message(host, reply)
  await received.waitFor()
  assert.equal(await received.locator('.by strong').textContent(), name)
  assert.equal(await button(received, 'Delete message').count(), 0)
  const [download] = await Promise.all([
    host.waitForEvent('download'),
    received.getByRole('link', { name: payload.name }).click(),
  ])
  assert.equal(download.suggestedFilename(), payload.name)
  assert.deepEqual(await readFile(await download.path()), payload.buffer)

  const own = message(guest, reply)
  await button(own, 'Delete message').click()
  await button(own, 'Cancel').click()
  await own.getByRole('link', { name: payload.name }).waitFor()
  await button(own, 'Delete message').click()
  await button(own, 'Delete').click()
  await received.waitFor({ state: 'detached' })
  assert.equal(await host.getByRole('link', { name: payload.name }).count(), 0)

  await guest.reload()
  await button(guest, 'Share').click()
  assert.equal(await guestDialog.getByLabel('Active member').locator('option:checked').textContent(), name)
  await button(guestDialog, 'Close').click()
  await button(guest, 'Team chat').click()
  await incoming.waitFor()
  assert.equal(await own.count(), 0)
  assert.ok(roomWrites.length >= 2)
  assert.ok(roomWrites.every((payload) => !payload.includes(privateText)))
  await host.reload()
  await button(host, 'Chat with Nova').click()
  await host.getByText(privateText).waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Passed: shared link, two independent identities, two-way chat, attachment validation, download, deletion and reload.',
  )
} finally {
  await browser.close()
}
