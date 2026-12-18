import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

const url = process.env.TEST_URL || pathToFileURL(resolve('Dispatch.html')).href
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
const errors = []
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const p = await context.newPage()
  p.setDefaultTimeout(5000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  p.on('requestfailed', (r) => errors.push(r.url().slice(0, 100)))
  const button = (name) => p.getByRole('button', { name, exact: true })
  const dialog = p.getByRole('dialog')
  const field = (name) => dialog.getByLabel(name, { exact: true })
  const preview = p.locator('.flora-site')
  const booking = preview.locator('.flora-booking')
  const version = (v) => p.locator('.preview-toolbar').getByRole('button', { name: 'v' + v, exact: true })
  const open = async () => {
    await p.goto(url, { waitUntil: 'networkidle' })
    await button('Preview').click()
  }

  await open()
  await version(3).waitFor()
  await button('Edit').click()
  const save = button('Save as v4')
  assert.ok(await save.isDisabled(), 'Unchanged drafts should not produce revisions')
  await field('Sunday hours').fill('18:00 – 09:00')
  assert.ok(await save.isDisabled(), 'Closing before opening should block save')
  await field('Sunday hours').fill('09:00 – 16:00')
  await field('Headline').fill('Café Linden')
  await field('Brand color').fill('#f5f5f5')
  assert.ok(await save.isDisabled(), 'Low contrast text should block save')
  await button('Undo Brand color').click()
  await dialog.locator('ins').filter({ hasText: 'Café Linden' }).waitFor()
  await save.click()
  await version(4).waitFor()
  await preview.getByRole('heading', { name: 'Café Linden', exact: true }).waitFor()
  await preview.getByText('09:00 – 16:00', { exact: true }).waitFor()
  assert.equal(await button('Open comment 1').count(), 0, 'v3 pins should not appear on v4')

  // The chosen Sunday is always at least a week away, including around timezone boundaries.
  const sunday = new Date()
  sunday.setUTCDate(sunday.getUTCDate() + 14 - sunday.getUTCDay())
  await button('Reserve a table').click()
  await p.waitForFunction(() => {
    const form = document.querySelector('.flora-booking form').getBoundingClientRect()
    const view = document.querySelector('.site-window').getBoundingClientRect()
    return form.top >= view.top && form.bottom <= view.bottom
  })
  await booking.getByLabel('Name', { exact: true }).fill('Demo guest')
  await booking.getByLabel('Party size').selectOption('4')
  await booking.getByLabel('Date', { exact: true }).fill(sunday.toISOString().slice(0, 10))
  await booking.getByLabel('Time', { exact: true }).fill('16:00')
  await button('Request a table').click()
  await booking
    .getByRole('alert')
    .filter({ hasText: /opening hours/ })
    .waitFor()
  assert.equal(await button('Cancel request').count(), 0)
  // 15:30 was outside v3's hours. Accepting it proves the form uses the edited values.
  await booking.getByLabel('Time', { exact: true }).fill('15:30')
  await button('Request a table').click()
  await booking.getByRole('status').filter({ hasText: 'No reservation was sent' }).waitFor()
  await open()
  await version(4).waitFor()
  await button('Reserve a table').click()
  await booking.getByRole('listitem').filter({ hasText: 'Demo guest' }).waitFor()
  assert.match(await booking.getByRole('listitem').innerText(), /4 guests[\s\S]*15:30/)
  await button('Cancel request').click()
  await booking.getByText('Request cancelled.', { exact: true }).waitFor()
  assert.equal(await booking.getByRole('listitem').count(), 0)

  await button('Refresh preview').click()
  await p.getByText('Preview refreshed', { exact: true }).waitFor()
  await version(4).click()
  await button('v3 · Previous version').click()
  await preview.getByRole('heading', { name: 'Café Flora', exact: true }).waitFor()
  await preview.getByText('09:00 – 14:00', { exact: true }).waitFor()
  assert.ok(await button('Add a comment').isDisabled())
  await button('Open comment 1').click()
  await p
    .locator('.note.selected')
    .getByText(/Love the light in this photo/)
    .waitFor()
  await version(3).waitFor()
  assert.ok(await button('Add a comment').isDisabled(), 'Reading a pin must keep the original version')

  await button('Edit').click()
  await dialog.getByText(/Editing a copy of v3/).waitFor()
  await button('Save as v5').click()
  await version(5).waitFor()
  await preview.getByRole('heading', { name: 'Café Flora', exact: true }).waitFor()
  await version(5).click()
  await button('v4 · Previous version').click()
  await preview.getByRole('heading', { name: 'Café Linden', exact: true }).waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Passed: website editing, checks, revision history, booking validation, cancellation and old pins.',
  )
} finally {
  if (errors.length) console.log(errors)
  await browser.close()
}
