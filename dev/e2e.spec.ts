import { expect, test } from '@playwright/test'

test('renders the form and submits successfully', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('heading', { name: 'CleverForms Dev' })).toBeVisible()

  await page.getByLabel('Name').fill('E2E User')
  await page.getByLabel('Email').fill('e2e@example.com')
  await page.getByLabel('Message').fill('Hello from Playwright')

  await page.getByRole('button', { name: 'Submit' }).click()

  // First submission triggers the API route compile + schema pull, so allow extra time.
  await expect(page.getByRole('status')).toContainText('Thanks! Your message has been received.', { timeout: 30000 })
})
