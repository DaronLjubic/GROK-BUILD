import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  p.setDefaultTimeout(7500)
  const errors = []
  p.on('pageerror', (err) => errors.push(err.message))
  const button = (name) => p.getByRole('button', { name, exact: true })
  const url = process.env.TEST_URL || 'http://127.0.0.1:5173/'
  const requests = []
  await p.route('**/api/dispatch/status', (route) => route.fulfill({ json: { live: true } }))
  await p.route('**/api/dispatch/chat', async (route) => {
    requests.push(route.request().postDataJSON())
    if (requests.length === 1) return route.fulfill({ status: 503, json: { error: 'Unavailable' } })
    if (requests.length === 3) return
    await route.fulfill({ json: { text: 'Test response restored.', changes: [] } })
  })
  await p.goto(url, { waitUntil: 'networkidle' })
  await button('Chat with Atlas').click()
  await button('Where could booking fail?').click()
  await button('Retry').click()
  await p.getByText('Test response restored.').waitFor()
  assert.equal(requests.length, 2)
  assert.equal(requests[0].text, requests[1].text)
  assert.equal(requests[1].agent, 5)
  await p.getByLabel('Message Atlas').fill('Start over')
  await button('Send message').click()
  await button('Stop reply').click()
  await p.getByText('Reply stopped.').waitFor()
  await button('Close direct chat').click()
  await button('Beyond the Terminal').click()
  await button('Workspace settings').click()
  await p.getByRole('switch', { name: 'Local-only agents' }).check()
  await button('Save changes').click()
  await button('Chat with Atlas').click()
  await p.getByLabel('Message Atlas').fill('hello')
  await button('Send message').click()
  await p.locator('.reply-actions').getByText('Local guide').waitFor()
  assert.equal(requests.length, 3)
  assert.deepEqual(errors, [])
  console.log('Passed: provider failure, retry, cancellation and switching to local guides.')
} finally {
  await browser.close()
}
