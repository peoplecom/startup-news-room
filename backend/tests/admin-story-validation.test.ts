import { describe, expect, it } from 'vitest';
import { Story } from '../src/models/Story.js';
import {
    automationCreateStorySchema,
    createStorySchema,
    updateStorySchema,
} from '../src/validators/admin.validators.js';

const storyInput = {
    title: 'A new startup story',
    summary: 'A detailed subheading with enough characters to meet validation requirements.',
    content: '<p>The required article text.</p>',
    imageUrl: 'https://example.com/image.jpg',
    categories: ['funding'],
};

describe('admin story validation', () => {
    it('allows stories without source metadata and requires article content', () => {
        expect(createStorySchema.safeParse(storyInput).success).toBe(true);
        expect(createStorySchema.safeParse({ ...storyInput, content: '   ' }).success).toBe(false);
    });

    it('accepts both static homepage feature slots', () => {
        expect(createStorySchema.safeParse({ ...storyInput, homepageSlot: 'top1' }).success).toBe(true);
        expect(createStorySchema.safeParse({ ...storyInput, homepageSlot: 'top2' }).success).toBe(true);
    });

    it('can persist a new story without source metadata', () => {
        const story = new Story({ ...storyInput, slug: 'new-story' });

        expect(story.validateSync()).toBeUndefined();
        expect(story.sourceName).toBe('');
        expect(story.sourceUrl).toBe('');
    });

    it('continues accepting legacy source metadata and preserves backdated news dates', () => {
        const newsDate = new Date('2020-06-15T10:30:00.000Z');
        const result = createStorySchema.parse({
            ...storyInput,
            sourceName: 'Legacy source',
            sourceUrl: 'https://example.com/article',
            publishedAt: newsDate,
        });

        expect(result.sourceName).toBe('Legacy source');
        expect(result.sourceUrl).toBe('https://example.com/article');
        expect(result.publishedAt).toEqual(newsDate);
    });

    it('allows partial updates that omit article content', () => {
        expect(updateStorySchema.safeParse({ title: 'Updated headline' }).success).toBe(true);
    });

    it('validates optional editorial sections with secure image URLs and bounded content', () => {
        const editorialSection = {
            heading: 'Mac mini',
            text: 'Why it is a useful option for AI workloads.',
            imageUrl: 'https://example.com/mac-mini.jpg',
            imageAlt: 'Mac mini computer',
            imageCaption: 'Compact desktop computer',
        };

        expect(createStorySchema.safeParse({
            ...storyInput,
            editorialSections: [editorialSection],
        }).success).toBe(true);
        expect(createStorySchema.safeParse({
            ...storyInput,
            editorialSections: [{
                heading: 'Why it matters',
                text: 'This section explains the details without an accompanying image.',
            }],
        }).success).toBe(true);
        expect(automationCreateStorySchema.safeParse({
            headline: storyInput.title,
            category: 'funding',
            summary: storyInput.summary,
            content: storyInput.content,
            imageUrl: storyInput.imageUrl,
            editorialSections: [{
                heading: 'Why it matters',
                text: 'This section explains the details without an accompanying image.',
            }],
        }).success).toBe(true);
        expect(createStorySchema.safeParse({
            ...storyInput,
            editorialSections: [{ ...editorialSection, imageUrl: 'http://example.com/mac-mini.jpg' }],
        }).success).toBe(false);
        expect(createStorySchema.safeParse({
            ...storyInput,
            editorialSections: [{
                heading: 'Why it matters',
                text: 'This section cannot have image metadata without an image.',
                imageCaption: 'Caption without an image',
            }],
        }).success).toBe(false);
        expect(createStorySchema.safeParse({
            ...storyInput,
            editorialSections: Array.from({ length: 21 }, () => editorialSection),
        }).success).toBe(false);
        expect(createStorySchema.safeParse({
            ...storyInput,
            content: 'x'.repeat(40000),
            editorialSections: Array.from({ length: 6 }, () => ({
                ...editorialSection,
                text: 'y'.repeat(2000),
            })),
        }).success).toBe(false);
    });

    it('sanitizes editorial section text and captions when validating a story', async () => {
        const story = new Story({
            ...storyInput,
            slug: 'editorial-story',
            editorialSections: [{
                heading: '<b>Mac mini</b>',
                text: '<p>Useful <strong>AI</strong> workstation</p><script>alert(1)</script>',
                imageUrl: 'https://example.com/mac-mini.jpg',
                imageAlt: '<img src=x onerror=alert(1)>Computer',
                imageCaption: '<em>Compact desktop</em>',
            }],
        });

        await story.validate();

        expect(story.editorialSections[0]?.heading).toBe('Mac mini');
        expect(story.editorialSections[0]?.text).toContain('<strong>AI</strong>');
        expect(story.editorialSections[0]?.text).not.toContain('<script>');
        expect(story.editorialSections[0]?.imageAlt).toBe('Computer');
        expect(story.editorialSections[0]?.imageCaption).toBe('Compact desktop');
    });

    it('can persist an editorial section without an image', async () => {
        const story = new Story({
            ...storyInput,
            slug: 'editorial-text-only',
            editorialSections: [{
                heading: 'Why it matters',
                text: 'This section explains the details without an accompanying image.',
            }],
        });

        await story.validate();

        expect(story.editorialSections[0]?.imageUrl).toBeUndefined();
    });
});
