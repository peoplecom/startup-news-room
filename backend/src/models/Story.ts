import mongoose, { Schema, type HydratedDocument, type InferSchemaType } from 'mongoose';
import slugify from 'slugify';
import { nanoid } from 'nanoid';
import { stripHtml, sanitizeContent } from '../utils/sanitize.js';

const keyFactSchema = new Schema(
    {
        label: { type: String, required: true, trim: true, maxlength: 80 },
        value: { type: String, required: true, trim: true, maxlength: 300 },
    },
    { _id: false },
);

const editorialSectionSchema = new Schema(
    {
        heading: { type: String, default: '', trim: true, maxlength: 180 },
        text: { type: String, required: true, trim: true, maxlength: 2000 },
        imageUrl: { type: String, trim: true, match: /^https:\/\// },
        imageAlt: { type: String, default: '', trim: true, maxlength: 300 },
        imageCaption: { type: String, default: '', trim: true, maxlength: 300 },
    },
    { _id: false },
);

const storySchema = new Schema(
    {
        title: { type: String, required: true, trim: true, minlength: 10, maxlength: 180 },
        seoTitle: { type: String, default: '', trim: true, maxlength: 180 },
        slug: { type: String, required: true, unique: true, trim: true, immutable: true },
        summary: { type: String, required: true, trim: true, minlength: 40, maxlength: 500 },
        // 👇 Increased maxlength to 50,000 for HTML tables
        content: { type: String, default: '', trim: true, maxlength: 50000 },
        editorialSections: {
            type: [editorialSectionSchema],
            default: [],
            validate: [(sections: unknown[]) => sections.length <= 20, 'A story may have at most 20 editorial sections'],
        },
        author: { type: String, default: 'Staff', trim: true, maxlength: 120 },
        imageUrl: { type: String, required: true, trim: true },
        imageCredit: { type: String, default: '', trim: true, maxlength: 200 },
        sourceName: { type: String, default: '', trim: true, maxlength: 120 },
        sourceUrl: { type: String, default: '', trim: true },
        category: { type: String, trim: true },
        categories: { type: [String], required: true, default: [], index: true },

        // Phase 2 Additions
        region: { type: String, enum: ['Karnataka', 'India', 'Global'], default: 'India' },
        city: { type: String, default: '', trim: true, maxlength: 80 },
        companies: { type: [String], default: [] },
        keyFacts: { type: [keyFactSchema], default: [], validate: [(facts: unknown[]) => facts.length <= 8, 'A story may have at most 8 key facts'] },
        fundingDetails: {
            amountINR: { type: String, default: '' },
            amountUSD: { type: String, default: '' },
            round: { type: String, default: '' },
            investors: { type: [String], default: [] },
        },
        isSponsored: { type: Boolean, default: false },
        sponsorName: { type: String, default: '', trim: true },
        homepageSlot: { type: String, enum: ['lead', 'top1', 'top2', 'top', 'none'], default: 'none' },
        breakingExpiresAt: { type: Date, default: null },
        breakingStartedAt: { type: Date, default: null },

        tags: {
            type: [String],
            default: [],
            validate: [(v: string[]) => v.length <= 8, 'A story may have at most 8 tags'],
        },
        status: { type: String, enum: ['draft', 'published'], default: 'draft' },
        publishedAt: { type: Date, default: () => new Date() },
        readTime: { type: Number, default: 1, min: 1 },
        isFeatured: { type: Boolean, default: false },
        isBreaking: { type: Boolean, default: false },
        createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
        newsSubmissionId: { type: Schema.Types.ObjectId, ref: 'NewsSubmission', immutable: true },
        automationRequestKeyHash: { type: String, select: false },
        automationRequestHash: { type: String, select: false },
    },
    {
        timestamps: true,
        toJSON: {
            versionKey: false,
            transform: (_doc, ret: Record<string, unknown>) => {
                delete ret.__v;
                delete ret.automationRequestKeyHash;
                delete ret.automationRequestHash;
                return ret;
            },
        },
        toObject: {
            transform: (_doc, ret: Record<string, unknown>) => {
                delete ret.automationRequestKeyHash;
                delete ret.automationRequestHash;
                return ret;
            },
        },
    },
);

// Indexes
storySchema.index({ status: 1, publishedAt: -1 });
storySchema.index({ region: 1, status: 1, publishedAt: -1 });
storySchema.index({ category: 1, status: 1, publishedAt: -1 });
storySchema.index({ isFeatured: 1 });
storySchema.index({ isBreaking: 1, publishedAt: -1 });
storySchema.index({ newsSubmissionId: 1 }, { unique: true, sparse: true });
storySchema.index({ automationRequestKeyHash: 1 }, { unique: true, sparse: true });
storySchema.index(
    { title: 'text', tags: 'text', summary: 'text', companies: 'text' },
    { weights: { title: 10, companies: 8, tags: 5, summary: 2 }, name: 'story_text' },
);

// Hooks
storySchema.pre('validate', async function (this: HydratedDocument<StoryAttrs>) {
    if (typeof this.title === 'string') this.title = stripHtml(this.title);
    if (typeof this.summary === 'string') this.summary = stripHtml(this.summary);
    if (typeof this.content === 'string') this.content = sanitizeContent(this.content);
    if (Array.isArray(this.editorialSections)) {
        for (const section of this.editorialSections) {
            section.heading = stripHtml(section.heading);
            section.text = sanitizeContent(section.text);
            section.imageAlt = stripHtml(section.imageAlt);
            section.imageCaption = stripHtml(section.imageCaption);
        }
    }

    if (Array.isArray(this.tags)) {
        const cleaned = this.tags.map((t) => stripHtml(String(t)).trim().toLowerCase()).filter(Boolean);
        this.tags = Array.from(new Set(cleaned)).slice(0, 8);
    }

    if (Array.isArray(this.companies)) {
        const cleaned = this.companies.map((c) => stripHtml(String(c)).trim()).filter(Boolean);
        this.companies = Array.from(new Set(cleaned));
    }

    const sectionText = this.editorialSections.map((section) => stripHtml(section.text));
    const text = [this.title, this.summary, stripHtml(this.content), ...sectionText].filter(Boolean).join(' ');
    const words = text.split(/\s+/).filter(Boolean).length;
    this.readTime = Math.max(1, Math.ceil(words / 200));

    if (!this.isBreaking) {
        this.breakingStartedAt = null;
        this.breakingExpiresAt = null;
    } else if (this.isNew || this.isModified('isBreaking')) {
        const now = new Date();
        this.breakingStartedAt = now;
        const automaticExpiry = new Date(now.getTime() + 24 * 60 * 60 * 1000);
        const customExpiry = this.isModified('breakingExpiresAt') && this.breakingExpiresAt;
        this.breakingExpiresAt = customExpiry && customExpiry < automaticExpiry
            ? customExpiry
            : automaticExpiry;
    } else if (!this.breakingStartedAt && !this.breakingExpiresAt) {
        const startedAt = this.updatedAt ?? this.publishedAt ?? new Date();
        this.breakingStartedAt = startedAt;
        this.breakingExpiresAt = new Date(startedAt.getTime() + 24 * 60 * 60 * 1000);
    }

    if (this.isNew && !this.slug) {
        const titleWithoutSymbols = (this.title || 'story').replace(/[\p{S}%&]/gu, '');
        const base = slugify(titleWithoutSymbols, { lower: true, strict: true, trim: true }) || 'story';
        let candidate = base;
        for (let i = 0; i < 10; i += 1) {
            const clash = await mongoose.model('Story').exists({ slug: candidate });
            if (!clash) break;
            candidate = `${base}-${nanoid(6).toLowerCase()}`;
        }
        this.slug = candidate;
    }
});

storySchema.pre('save', async function (this: HydratedDocument<StoryAttrs>) {
    if (this.homepageSlot === 'lead' || this.homepageSlot === 'top1' || this.homepageSlot === 'top2') {
        await mongoose.model('Story').updateMany(
            { _id: { $ne: this._id }, homepageSlot: this.homepageSlot },
            { $set: { homepageSlot: 'none' } },
        );
    }
    if (this.isFeatured) {
        await mongoose.model('Story').updateMany(
            { _id: { $ne: this._id }, isFeatured: true },
            { $set: { isFeatured: false } },
        );
    }
});

export type StoryAttrs = InferSchemaType<typeof storySchema>;
export type StoryDoc = HydratedDocument<StoryAttrs>;

export const Story =
    (mongoose.models.Story as mongoose.Model<StoryAttrs>) ||
    mongoose.model<StoryAttrs>('Story', storySchema);