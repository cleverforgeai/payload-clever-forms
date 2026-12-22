import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { buildConfig, getPayload, type CollectionConfig } from 'payload'
import cleverForms from '../index.js'

const Users: CollectionConfig = {
  slug: 'users',
  auth: true,
  fields: [],
}

test('rate limiting rejects submissions beyond the configured window', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'clever-forms-ratelimit-'))
  const dbPath = join(directory, 'integration.db')

  const config = await buildConfig({
    secret: 'clever-forms-ratelimit-test-secret',
    db: sqliteAdapter({ client: { url: `file:${dbPath}` } }),
    collections: [Users],
    plugins: [cleverForms({ rateLimit: { max: 1, windowMs: 60_000 } })],
  })

  const payload = await getPayload({ config })

  try {
    const form = await payload.create({
      collection: 'clever-forms',
      overrideAccess: true,
      data: {
        title: 'Rate Limited Form',
        status: 'published',
        pages: [{ fields: [{ name: 'email', label: 'Email', type: 'email', required: true }] }],
      },
    })

    await payload.create({
      collection: 'clever-form-submissions',
      data: { form: form.id, data: { email: 'first@example.org' } },
    })

    await assert.rejects(() => payload.create({
      collection: 'clever-form-submissions',
      data: { form: form.id, data: { email: 'second@example.org' } },
    }), /Too many requests/)
  } finally {
    await payload.destroy()
    await rm(directory, { recursive: true, force: true }).catch(() => {})
  }
})
