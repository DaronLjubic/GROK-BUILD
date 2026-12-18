import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

const url = process.env.TEST_URL || pathToFileURL(resolve('Dispatch.html')).href
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
const errors = []
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  p.setDefaultTimeout(7000)
  p.on('pageerror', (e) => errors.push(e.message))
  let calls = 0
  p.on('request', (req) => {
    if (req.url().endsWith('/api/dispatch/chat')) calls++
  })
  await p.addInitScript(() => localStorage.setItem('dispatch.offline', '1'))
  await p.goto(url, { waitUntil: 'networkidle' })
  const button = (name) => p.getByRole('button', { name, exact: true })
  const dm = p.locator('.direct-chat')
  const send = async (name, s) => {
    const box = dm.getByLabel('Message ' + name, { exact: true })
    await box.fill(s)
    await box.press('Enter')
    await dm.locator('.reply-actions').last().waitFor()
  }
  await button('Chat with Nova').click()
  const replies = new Set()
  for (const name of ['Nova', 'Atlas', 'Echo']) {
    await button(name).click()
    assert.equal(await dm.locator('.dm-item').count(), 0)
    await send(name, 'What do you think about our current homepage?')
    const reply = dm.locator('.dm-item').last()
    assert.match(await reply.innerText(), /Local guide/)
    replies.add(await reply.locator('p').innerText())
  }
  assert.equal(replies.size, 3)
  await button('Atlas').click()
  await send('Atlas', 'Plan a backend task')
  await button('Create suggested task').click()
  await dm.getByText('Created DIS-15').waitFor()
  await button('Close direct chat').click()
  await button('Edit Prevent duplicate reservations').click()
  await button('Run agent').click()
  await button('Add to DIS-15').click()
  await dm.getByText('Saved to DIS-15').waitFor()
  await button('Close direct chat').click()
  await button('Edit Prevent duplicate reservations').click()
  await p
    .getByRole('dialog')
    .getByText(/Atlas · For DIS-15/)
    .waitFor()
  await p.keyboard.press('Escape')
  await button('Team chat').click()
  await p.getByLabel('Message the team').fill('@Nova @Atlas @Echo What are you working on?')
  await button('Send message').click()
  await p.locator('.team-chat .reply-actions').nth(2).waitFor()
  assert.equal(await p.locator('.team-chat .reply-actions').count(), 3)
  assert.doesNotMatch(await p.locator('.team-chat').innerText(), /Plan a backend task/)
  await button('Close panel').click()
  await button('Preview').click()
  await button('Open comment 1').click()
  await p.locator('.note.selected').getByRole('button', { name: 'Request change' }).click()
  await button('Review changes').click()
  await button('Save as v4').click()
  await p.locator('.preview-toolbar').getByText('v4', { exact: true }).waitFor()
  await button('Approve').click()
  await button('Approve v4').click()
  await button('Approved').click()
  await button('Reopen review').click()
  await button('Approve').waitFor()
  await button('Board').click()
  await p.reload({ waitUntil: 'networkidle' })
  await button('Chat with Nova').click()
  await button('Open v4').waitFor()
  await p.setViewportSize({ width: 320, height: 640 })
  await button('Echo').click()
  await send('Echo', 'What are you working on?')
  await button('Clear conversation').click()
  await button('Clear').click()
  assert.equal(await dm.locator('.dm-item').count(), 0)
  assert.ok(await dm.evaluate((el) => el.scrollWidth <= el.clientWidth))
  await button('Nova').click()
  await button('Open v4').click()
  await p.locator('.preview-toolbar').getByText('v4', { exact: true }).waitFor()
  assert.equal(calls, 0, 'Local-only guides must never send a prompt to the server')
  assert.deepEqual(errors, [])
  console.log(
    'Passed: three distinct local guides, private threads, suggested task, agent run, task notes, team mentions, feedback to revision, reopen review, phone controls and persistence.',
  )
} finally {
  await browser.close()
}
