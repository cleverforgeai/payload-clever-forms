import type { Payload } from 'payload'

import { devUser } from './helpers/credentials.js'

export const seed = async (payload: Payload) => {
  const { totalDocs: userCount } = await payload.count({
    collection: 'users',
    where: { email: { equals: devUser.email } },
  })

  if (!userCount) {
    await payload.create({
      collection: 'users',
      data: devUser,
    })
  }

  const { totalDocs: formCount } = await payload.count({
    collection: 'clever-forms',
    where: { title: { equals: 'Contact Form' } },
  })

  if (!formCount) {
    await payload.create({
      collection: 'clever-forms',
      overrideAccess: true,
      data: {
        title: 'Contact Form',
        status: 'published',
        pages: [{
          title: 'Contact Us',
          fields: [
            { name: 'name', label: 'Name', type: 'text', required: true },
            { name: 'email', label: 'Email', type: 'email', required: true },
            { name: 'message', label: 'Message', type: 'textarea', required: true },
          ],
        }],
        settings: {
          successMessage: {
            root: {
              type: 'root',
              format: '',
              indent: 0,
              version: 1,
              direction: 'ltr',
              children: [{
                type: 'paragraph',
                format: '',
                indent: 0,
                version: 1,
                direction: 'ltr',
                children: [{
                  type: 'text',
                  text: 'Thanks! Your message has been received.',
                  detail: 0,
                  format: 0,
                  mode: 'normal',
                  style: '',
                  version: 1,
                }],
              }],
            },
          },
        },
      },
    })
  }
}
