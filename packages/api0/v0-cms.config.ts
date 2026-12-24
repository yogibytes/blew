import { z } from 'zod'
import { defaultSchema, defineCollection, defineConfig, fields } from 'v0-cms/config'

const itemSchema = z.object({
  title: z.string().optional(),
  body: fields.markdown().optional(),
  href: z.string().optional(),
  actionLabel: z.string().optional(),
})

const sectionSchema = z.object({
  heading: z.string(),
  anchor: z.string().optional(),
  layout: z.enum(['prose', 'steps', 'cards', 'columns', 'pricing', 'faq', 'definitions', 'timeline', 'tags', 'closing', 'table']).default('prose'),
  intro: fields.markdown().optional(),
  body: fields.markdown().optional(),
  items: z.array(itemSchema).default([]),
  table: z.object({
    headers: z.array(z.string()),
    rows: z.array(z.object({ cells: z.array(z.string()) })),
  }).optional(),
  snippets: z.array(z.object({
    label: z.string().optional(),
    language: z.string().default('text'),
    code: z.string(),
  })).default([]),
})

const pageSchema = defaultSchema.extend({
  label: fields.text(),
  subtitle: fields.markdown(),
  primaryCtaLabel: z.string().optional(),
  primaryCtaHref: z.string().optional(),
  secondaryCtaLabel: z.string().optional(),
  secondaryCtaHref: z.string().optional(),
  sidebar: z.array(z.object({
    title: z.string(),
    items: z.array(z.object({ label: z.string(), href: z.string() })),
  })).optional(),
  sections: z.array(sectionSchema).default([]),
})

export type MarketingPageData = z.infer<typeof pageSchema>
export type MarketingSectionData = MarketingPageData['sections'][number]

export default defineConfig({
  collections: {
    pages: defineCollection({
      label: 'Marketing pages',
      titleField: 'title',
      schema: pageSchema,
    }),
  },
})
