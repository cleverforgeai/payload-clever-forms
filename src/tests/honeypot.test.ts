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

test('honeypot rejects bot submissions and does not store them', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'clever-forms-honeypot-'))
  const dbPath = join(directory, 'integration.db')

  const config = await buildConfig({
    secret: 'clever-forms-honeypot-test-secret',
    db: sqliteAdapter({ client: { url: `file:${dbPath}` } }),
    collections: [Users],
    plugins: [cleverForms({})],
  })

  const payload = await getPayload({ config })

  try {
    const form = await payload.create({
      collection: 'clever-forms',
      overrideAccess: true,
      data: {
        title: 'Honeypot Form',
        status: 'published',
        pages: [{ fields: [{ name: 'email', label: 'Email', type: 'email', required: true }] }],
      },
    })

    await assert.rejects(() => payload.create({
      collection: 'clever-form-submissions',
      data: { form: form.id, data: { email: 'bot@example.org', website: 'http://spam.example' } },
    }), /rejected/)

    const submission = await payload.create({
      collection: 'clever-form-submissions',
      data: { form: form.id, data: { email: 'human@example.org' } },
    })
    assert.equal(submission.submitterEmail, 'human@example.org')
  } finally {
    await payload.destroy()
    await rm(directory, { recursive: true, force: true }).catch(() => {})
  }
})
