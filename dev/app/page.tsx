import config from '@payload-config'
import { getPayload } from 'payload'

import { CleverForm } from '@cleverforge/payload-clever-forms/react'

export default async function Home() {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'clever-forms',
    where: { title: { equals: 'Contact Form' } },
    limit: 1,
  })
  const form = docs[0]

  return (
    <main style={{ maxWidth: 480, margin: '0 auto', padding: 24 }}>
      <h1>CleverForms Dev</h1>
      {form ? (
        <CleverForm form={form as never} />
      ) : (
        <p>No form found. Start the dev server once to run the seed, then refresh.</p>
      )}
    </main>
  )
}
