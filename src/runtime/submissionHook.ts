import type { CollectionAfterChangeHook, CollectionBeforeChangeHook, PayloadRequest } from 'payload'
import { APIError } from 'payload'

import type { CleverFormDefinition, CleverFormsPluginOptions } from '../types.js'
import { validateSubmission } from './validation.js'
import { sendFormNotifications } from './email.js'
import { validateUploadReferences } from './uploads.js'
import { formatSubmissionSummary, getSubmissionEmail } from './submissionSummary.js'

type RateLimiter = ReturnType<typeof import('./rateLimit.js').createRateLimiter>

const resolveHoneypotFieldName = (options: CleverFormsPluginOptions): string | undefined => {
  if (options.honeypot === false) return undefined
  if (typeof options.honeypot === 'object' && options.honeypot.fieldName) return options.honeypot.fieldName
  return 'website'
}

const readHeader = (req: PayloadRequest, name: string): string | undefined => {
  const headers = req.headers as unknown
  if (!headers) return undefined
  if (typeof (headers as Headers).get === 'function') return (headers as Headers).get(name) ?? undefined
  const value = (headers as Record<string, unknown>)[name]
  return typeof value === 'string' ? value : undefined
}

const deriveSourceURL = (req: PayloadRequest): string | undefined => {
  for (const name of ['origin', 'referer']) {
    const value = readHeader(req, name)
    if (!value) continue
    try {
      const url = new URL(value)
      if (url.protocol === 'http:' || url.protocol === 'https:') return url.toString()
    } catch {
      // Ignore malformed values.
    }
  }
  return undefined
}

export const createSubmissionHook = (
  formsSlug: string,
  options: CleverFormsPluginOptions,
  rateLimiter?: RateLimiter,
): CollectionBeforeChangeHook => async ({ data, operation, req }) => {
  if (operation !== 'create') return data

  if (rateLimiter && !(await rateLimiter.isAllowed(req))) {
    const message =
      options.rateLimit && typeof options.rateLimit === 'object' && options.rateLimit.message
        ? options.rateLimit.message
        : 'Too many requests. Please try again later.'
    throw new APIError(message, 429)
  }

  const formID = typeof data.form === 'object' && data.form !== null ? data.form.id : data.form
  if (!formID) throw new Error('A form is required.')

  const form = await req.payload.findByID({ collection: formsSlug, id: formID, depth: 0, req, overrideAccess: true }) as unknown as CleverFormDefinition
  if (form.status !== 'published') throw new Error('This form is not accepting submissions.')
  if (form.settings?.requireAuthentication && !req.user) throw new Error('Authentication is required to submit this form.')

  const rawData = (data.data ?? {}) as Record<string, unknown>

  // Honeypot: humans never fill the hidden field. Skip the check when the form
  // legitimately defines a field with the same name.
  const formFieldNames = new Set(
    (form.pages ?? []).flatMap((page) => (page.fields ?? []).map((field) => field.name)),
  )
  const honeypotField = resolveHoneypotFieldName(options)
  if (honeypotField && !formFieldNames.has(honeypotField)) {
    const honeypotValue = rawData[honeypotField]
    if (typeof honeypotValue === 'string' && honeypotValue.trim().length > 0) {
      throw new APIError('This form submission was rejected.', 400)
    }
  }

  if (options.beforeSubmission) await options.beforeSubmission({ form, data: rawData, rawData, req })

  const validated = validateSubmission(form, rawData, options.customFieldTypes ?? [])
  await validateUploadReferences(form, validated, req)

  if (options.handlePayment) await options.handlePayment({ form, data: validated, req })

  data.data = validated
  data.status = 'submitted'
  data.submittedAt = new Date().toISOString()
  data.submissionSummary = formatSubmissionSummary(form, validated)
  // Derive from validated data only — never trust a client-supplied value.
  data.submitterEmail = getSubmissionEmail(form, validated)
  data.sourceURL = deriveSourceURL(req)

  return data
}

export const createAfterSubmissionHook = (
  formsSlug: string,
  options: CleverFormsPluginOptions,
): CollectionAfterChangeHook => async ({ doc, operation, req }) => {
  if (operation !== 'create') return doc

  const formID = typeof doc.form === 'object' && doc.form !== null ? doc.form.id : doc.form
  const form = await req.payload.findByID({ collection: formsSlug, id: formID, depth: 0, req, overrideAccess: true }) as unknown as CleverFormDefinition
  const data = (doc.data ?? {}) as Record<string, unknown>
  const args = { form, data, req }

  await sendFormNotifications(form, data, args, options)
  if (options.onSubmission) await options.onSubmission(args)

  return doc
}
