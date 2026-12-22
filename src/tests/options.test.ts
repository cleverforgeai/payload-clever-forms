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

test('cleverForms respects custom slugs and enabled:false', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'clever-forms-slugs-'))
  const dbPath = join(directory, 'integration.db')

  const config = await buildConfig({
    secret: 'clever-forms-slug-test-secret',
    db: sqliteAdapter({ client: { url: `file:${dbPath}` } }),
    collections: [Users],
    plugins: [
      cleverForms({ formsSlug: 'custom-forms', submissionsSlug: 'custom-subs', adminGroup: 'Custom' }),
      cleverForms({ enabled: false }),
    ],
  })

  const payload = await getPayload({ config })

  try {
    assert.ok(payload.collections['custom-forms'])
    assert.ok(payload.collections['custom-subs'])
    assert.equal(payload.collections['clever-forms'], undefined)
    assert.equal(payload.collections['clever-form-submissions'], undefined)
  } finally {
    await payload.destroy()
    await rm(directory, { recursive: true, force: true }).catch(() => {})
  }
})
