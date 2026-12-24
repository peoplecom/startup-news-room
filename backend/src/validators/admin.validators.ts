import { z } from 'zod';
import { objectId, limitQuery, pageQuery } from './common.js';

const httpsUrl = z.string().url().refine((u) => u.startsWith('https://'), 'Must be an https URL');
const httpUrl = z.string().url().refine((u) => /^https?:\/\//i.test(u), 'Must be an http(s) URL');

const tagsField = z.array(z.string().trim().min(1).max(40)).max(8).optional();
const companiesField = z.array(z.string().trim().min(1).max(80)).optional();
const keyFactsField = z.array(z.object({
    label: z.string().trim().min(1).max(80),
    value: z.string().trim().min(1).max(300),
}).strict()).max(8).optional();

const editorialSectionsField = z.array(z.object({
    heading: z.string().trim().max(180).optional(),
    text: z.string().trim().min(1).max(2000),
    imageUrl: httpsUrl.optional(),
    imageAlt: z.string().trim().max(300).optional(),
    imageCaption: z.string().trim().max(300).optional(),
}).strict().refine(
    (section) => Boolean(section.imageUrl) || (!section.imageAlt && !section.imageCaption),
    'Image alt text and caption require an image URL',
)).max(20).optional();

const fundingDetailsSchema = z.object({
    amountINR: z.string().trim().max(50).optional(),
    amountUSD: z.string().trim().max(50).optional(),
    round: z.string().trim().max(50).optional(),
    investors: z.array(z.string().trim().max(80)).optional(),
}).optional();

const storyFieldsSchema = z
    .object({
        title: z.string().trim().min(10).max(180),
        seoTitle: z.string().trim().max(180).optional(),
        summary: z.string().trim().min(40).max(500),
        content: z.string().trim().min(1).max(50000),
        editorialSections: editorialSectionsField,
        author: z.string().trim().max(120).optional(),
        imageUrl: httpsUrl,
        imageCredit: z.string().trim().max(200).optional(),
        sourceName: z.string().trim().max(120).optional(),
        sourceUrl: httpUrl.optional(),
        categories: z.array(z.string().trim().toLowerCase().min(1).max(80)).min(1, "Select at least one category"),
        region: z.enum(['Karnataka', 'India', 'Global']).optional(),
        city: z.string().trim().max(80).optional(),
        companies: companiesField,
        keyFacts: keyFactsField,
        fundingDetails: fundingDetailsSchema,
        isSponsored: z.boolean().optional(),
        sponsorName: z.string().trim().max(120).optional(),
        homepageSlot: z.enum(['lead', 'top1', 'top2', 'top', 'none']).optional(),
        breakingExpiresAt: z.coerce.date().optional().nullable(),
        tags: tagsField,
        status: z.enum(['draft', 'published']).default('draft'),
        publishedAt: z.coerce.date().optional(),
        isFeatured: z.boolean().optional(),
        isBreaking: z.boolean().optional(),
   })
   .strict();

export const createStorySchema = storyFieldsSchema.superRefine((story, ctx) => {
   const sectionTextLength = story.editorialSections?.reduce((total, section) => total + section.text.length, 0) ?? 0;
   if (story.editorialSections?.length && story.content.length + sectionTextLength > 50000) {
       ctx.addIssue({
           code: z.ZodIssueCode.custom,
           path: ['editorialSections'],
           message: 'News Article and editorial section text must total 50,000 characters or fewer',
       });
   }
});

export const automationCreateStorySchema = storyFieldsSchema
    .omit({ title: true, categories: true })
    .extend({
        headline: storyFieldsSchema.shape.title,
        category: z.string().trim().toLowerCase().min(1).max(80),
    })
    .strict()
    .transform(({ headline, category, ...fields }) => ({
        ...fields,
        title: headline,
        categories: [category],
    }));

export const automationUpdateStorySchema = storyFieldsSchema
    .omit({ title: true, categories: true })
    .partial()
    .extend({
        headline: storyFieldsSchema.shape.title.optional(),
        category: z.string().trim().toLowerCase().min(1).max(80).optional(),
    })
    .strict()
    .refine((fields) => Object.keys(fields).length > 0, 'At least one story field is required')
    .transform(({ headline, category, ...fields }) => ({
        ...fields,
        ...(headline === undefined ? {} : { title: headline }),
        ...(category === undefined ? {} : { categories: [category] }),
    }));

export const updateStorySchema = storyFieldsSchema.partial().strict().superRefine((story, ctx) => {
    const sectionTextLength = story.editorialSections?.reduce((total, section) => total + section.text.length, 0) ?? 0;
    if (story.content !== undefined && story.editorialSections?.length && story.content.length + sectionTextLength > 50000) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['editorialSections'],
            message: 'News Article and editorial section text must total 50,000 characters or fewer',
        });
    }
});

export const adminListStoriesQuerySchema = z
    .object({
        status: z.enum(['draft', 'published']).optional(),
        category: z.string().trim().toLowerCase().max(80).optional(),
        region: z.string().trim().optional(),
        q: z.string().trim().min(1).max(120).optional(),
        page: pageQuery,
        limit: limitQuery(100, 20),
    })
    .strict();

export const adminNewsSubmissionsQuerySchema = z.object({
    status: z.enum(['pending', 'published', 'rejected']).default('pending'),
    page: pageQuery,
    limit: limitQuery(50, 20),
}).strict();

export const publishNewsSubmissionSchema = z.object({
    title: z.string().trim().min(10).max(180),
    summary: z.string().trim().min(40).max(500),
    content: z.string().trim().min(1).max(50000),
    keyFacts: keyFactsField,
    author: z.string().trim().max(120).optional(),
    imageUrl: httpsUrl,
    imageCredit: z.string().trim().max(200).optional(),
    category: z.string().trim().toLowerCase().min(1).max(80),
    publishedAt: z.coerce.date().nullable().optional(),
}).strict();

export const rejectNewsSubmissionSchema = z.object({
    reason: z.string().trim().max(500).optional(),
}).strict();

export const idParamSchema = z.object({ id: objectId }).strict();
export const linkPreviewSchema = z.object({ url: z.string().url().max(2048) }).strict();

export const createCategorySchema = z
    .object({
        name: z.string().trim().min(2).max(80),
        slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug may only contain lowercase letters, numbers and dashes').max(80),
        description: z.string().trim().max(300).optional(),
        order: z.coerce.number().int().min(0).max(999).optional(),
    })
    .strict();

export const updateCategorySchema = createCategorySchema.partial().strict();

export const messagesQuerySchema = z.object({ status: z.enum(['new', 'read']).optional(), page: pageQuery, limit: limitQuery(100, 20) }).strict();
export const markMessageSchema = z.object({ status: z.enum(['new', 'read']).default('read') }).strict();
export const subscribersQuerySchema = z.object({ status: z.enum(['active', 'unsubscribed']).optional(), page: pageQuery, limit: limitQuery(100, 20), format: z.enum(['json', 'csv']).optional() }).strict();

export type CreateStoryInput = z.infer<typeof createStorySchema>;
export type AutomationCreateStoryInput = z.infer<typeof automationCreateStorySchema>;
export type AutomationUpdateStoryInput = z.infer<typeof automationUpdateStorySchema>;
export type UpdateStoryInput = z.infer<typeof updateStorySchema>;
export type PublishNewsSubmissionInput = z.infer<typeof publishNewsSubmissionSchema>;