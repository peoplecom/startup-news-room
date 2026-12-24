import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { KeyFactsEditor } from "@/components/KeyFactsEditor";
import type { EditorialSection, KeyFact } from "@/types/story";
import {
    adminErrorMessage,
    categories as categoriesApi,
    linkPreview as linkPreviewApi,
    stories as storiesApi,
    uploads,
    type AdminCategory,
    type AdminStory,
} from "../lib/api";

interface FormState {
    title: string;
    seoTitle: string;
    summary: string;
    content: string;
    editorialSections: EditorialSection[];
    keyFacts: KeyFact[];
    author: string;
    imageUrl: string;
    imageCredit: string;
    categories: string[];
    companiesInput: string;
    tagsInput: string;
    // Funding
    fundingAmountINR: string;
    fundingAmountUSD: string;
    fundingRound: string;
    fundingInvestors: string;
    // Editorial Controls
    isSponsored: boolean;
    sponsorName: string;
    homepageSlot: "lead" | "top1" | "top2" | "top" | "none";
    breakingExpiresAt: string;
    // Status
    status: "draft" | "published";
    publishedAt: string;
    isFeatured: boolean;
    isBreaking: boolean;
}

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;

const empty: FormState = {
    title: "", seoTitle: "", summary: "", content: "", editorialSections: [], keyFacts: [], author: "Staff",
    imageUrl: "", imageCredit: "", categories: [],
    companiesInput: "", tagsInput: "",
    fundingAmountINR: "", fundingAmountUSD: "", fundingRound: "", fundingInvestors: "",
    isSponsored: false, sponsorName: "", homepageSlot: "none", breakingExpiresAt: "",
    status: "draft", publishedAt: "", isFeatured: false, isBreaking: false,
};

function toLocalInput(iso: string | null): string {
    if (!iso) return "";
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalInput(local: string): string | null {
    if (!local) return null;
    const d = new Date(local);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function storyToForm(s: AdminStory): FormState {
    return {
        title: s.title, seoTitle: s.seoTitle || "", summary: s.summary, content: s.content,
        editorialSections: s.editorialSections || [], keyFacts: s.keyFacts || [],
        author: s.author || "Staff", imageUrl: s.imageUrl, imageCredit: s.imageCredit,
        categories: s.categories?.length ? s.categories : [s.category].filter(Boolean),
        companiesInput: s.companies.join(", "), tagsInput: s.tags.join(", "),
        fundingAmountINR: s.fundingDetails?.amountINR || "",
        fundingAmountUSD: s.fundingDetails?.amountUSD || "",
        fundingRound: s.fundingDetails?.round || "",
        fundingInvestors: s.fundingDetails?.investors?.join(", ") || "",
        isSponsored: s.isSponsored, sponsorName: s.sponsorName || "",
        homepageSlot: s.homepageSlot || "none", breakingExpiresAt: toLocalInput(s.breakingExpiresAt),
        status: s.status, publishedAt: toLocalInput(s.publishedAt),
        isFeatured: s.isFeatured, isBreaking: s.isBreaking,
    };
}

function parseArrayInput(input: string, max = 99): string[] {
    return Array.from(new Set(input.split(",").map((t) => t.trim()).filter(Boolean))).slice(0, max);
}

export function StoryEditorPage() {
    const { id } = useParams<{ id: string }>();
    const isEdit = Boolean(id);
    const navigate = useNavigate();

    const [form, setForm] = useState<FormState>(empty);
    const [categories, setCategories] = useState<AdminCategory[]>([]);
    const [loading, setLoading] = useState(isEdit);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [uploadingEditorialSection, setUploadingEditorialSection] = useState<number | null>(null);
    const [linkBusy, setLinkBusy] = useState(false);
    const [previewUrl, setPreviewUrl] = useState("");
    const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});

    useEffect(() => {
        categoriesApi.list().then((cs) => {
            setCategories(cs);
        }).catch((err) => toast.error(adminErrorMessage(err, "Could not load categories")));
    }, []);

    useEffect(() => {
        if (!isEdit || !id) return;
        setLoading(true);
        storiesApi.list({ limit: 100 }).then((res) => {
            const story = res.data.find((s) => s._id === id);
            if (!story) { toast.error("Story not found"); navigate("/admin/stories"); return; }
            setForm(storyToForm(story));
        }).catch((err) => toast.error(adminErrorMessage(err, "Could not load story")))
            .finally(() => setLoading(false));
    }, [id, isEdit, navigate]);

    function update<K extends keyof FormState>(key: K, value: FormState[K]) {
        setForm((f) => ({ ...f, [key]: value }));
    }

    function validate(): boolean {
        const e: Partial<Record<keyof FormState, string>> = {};
        const t = form.title.trim(), s = form.summary.trim(), content = form.content.trim();

        if (t.length < 10) e.title = "At least 10 characters";
        if (t.length > 180) e.title = "At most 180 characters";

        if (s.length < 40) e.summary = "At least 40 characters";
        if (s.length > 500) e.summary = "At most 500 characters";
        if (!content) e.content = "Required";
        const hasIncompleteEditorialSection = form.editorialSections.some((section) => {
            const hasContent = Boolean(
                section.heading?.trim() || section.text.trim() || section.imageUrl?.trim() ||
                section.imageAlt?.trim() || section.imageCaption?.trim(),
            );
            const imageUrl = section.imageUrl?.trim();
            const hasImageMetadata = Boolean(section.imageAlt?.trim() || section.imageCaption?.trim());
            return hasContent && (
                !section.text.trim() ||
                (hasImageMetadata && !imageUrl) ||
                (Boolean(imageUrl) && !imageUrl?.startsWith("https://"))
            );
        });
        if (hasIncompleteEditorialSection) {
            e.editorialSections = "Each section needs story text. Image alt text or captions require an HTTPS image URL.";
        } else {
            const editorialTextLength = form.editorialSections.reduce(
                (total, section) => total + section.text.trim().length,
                0,
            );
            if (editorialTextLength > 0 && content.length + editorialTextLength > 50000) {
                e.editorialSections = "News Article and editorial section text must total 50,000 characters or fewer.";
            }
        }
        if (form.keyFacts.some((fact) => Boolean(fact.label.trim()) !== Boolean(fact.value.trim()))) {
            e.keyFacts = "Complete both the label and value, or remove the empty row.";
        }

        if (!form.imageUrl.startsWith("https://")) e.imageUrl = "Must be an https:// URL";

        if (!form.categories || form.categories.length === 0) {
            e.categories = "Select at least one category";
        }

        setErrors(e);
        return Object.keys(e).length === 0;
    }

    async function onSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!validate()) {
            toast.error("Please fix the highlighted fields before saving.");
            return;
        }
        setSaving(true);

        const publishedAt = form.publishedAt ? fromLocalInput(form.publishedAt) : undefined;
        if (form.publishedAt && !publishedAt) {
            toast.error("Please enter a valid news date.");
            setSaving(false);
            return;
        }

        const payload: Partial<AdminStory> = {
            title: form.title.trim(),
            seoTitle: form.seoTitle.trim(),
            summary: form.summary.trim(),
            content: form.content.trim(),
            editorialSections: form.editorialSections
                .filter((section) => section.text.trim())
                .map((section) => ({
                    heading: section.heading?.trim() || "",
                    text: section.text.trim(),
                    ...(section.imageUrl?.trim() ? { imageUrl: section.imageUrl.trim() } : {}),
                    imageAlt: section.imageAlt?.trim() || "",
                    imageCaption: section.imageCaption?.trim() || "",
                })),
            keyFacts: form.keyFacts
                .filter((fact) => fact.label.trim() && fact.value.trim())
                .map((fact) => ({ label: fact.label.trim(), value: fact.value.trim() })),
            author: form.author.trim(),
            imageUrl: form.imageUrl.trim(),
            imageCredit: form.imageCredit.trim(),
            categories: form.categories,
            companies: parseArrayInput(form.companiesInput),
            tags: parseArrayInput(form.tagsInput, 8),
            fundingDetails: {
                amountINR: form.fundingAmountINR.trim(),
                amountUSD: form.fundingAmountUSD.trim(),
                round: form.fundingRound.trim(),
                investors: parseArrayInput(form.fundingInvestors),
            },
            isSponsored: form.isSponsored,
            sponsorName: form.sponsorName.trim(),
            homepageSlot: form.homepageSlot,
            breakingExpiresAt: form.breakingExpiresAt ? fromLocalInput(form.breakingExpiresAt) : null,
            status: form.status,
            isFeatured: form.isFeatured,
            isBreaking: form.isBreaking,
        };
        if (publishedAt) payload.publishedAt = publishedAt;

        try {
            if (isEdit && id) {
                await storiesApi.update(id, payload);
                toast.success("Story updated");
            } else {
                await storiesApi.create(payload);
                toast.success("Story created");
            }
            navigate("/admin/stories");
        } catch (err) {
            toast.error(adminErrorMessage(err, "Save failed"));
        } finally {
            setSaving(false);
        }
    }

    async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploading(true);
        try {
            const result = await uploads.image(file);
            update("imageUrl", result.url);
            toast.success("Image uploaded");
        } catch (err) {
            toast.error(adminErrorMessage(err, "Upload failed"));
        } finally {
            setUploading(false);
            e.target.value = "";
        }
    }

    async function onEditorialImageUpload(index: number, e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
            toast.error("Choose a JPEG, PNG, or WebP image.");
            e.target.value = "";
            return;
        }
        if (file.size > MAX_IMAGE_SIZE_BYTES) {
            toast.error("Image must be 5 MB or smaller.");
            e.target.value = "";
            return;
        }

        setUploadingEditorialSection(index);
        try {
            const result = await uploads.image(file);
            updateEditorialSection(index, { imageUrl: result.url });
            toast.success("Image uploaded to Cloudinary");
        } catch (err) {
            toast.error(adminErrorMessage(err, "Upload failed"));
        } finally {
            setUploadingEditorialSection(null);
            e.target.value = "";
        }
    }

    async function onAutoFill() {
        if (!previewUrl.trim()) return;
        setLinkBusy(true);
        try {
            const preview = await linkPreviewApi.fetch(previewUrl.trim());
            setForm((f) => ({
                ...f,
                title: preview.title || f.title,
                summary: preview.description || f.summary,
                imageUrl: preview.imageUrl || f.imageUrl,
            }));
            toast.success("Form filled from source");
        } catch (err) {
            toast.error(adminErrorMessage(err, "Could not fetch link"));
        } finally {
            setLinkBusy(false);
        }
    }

    function updateEditorialSection(index: number, patch: Partial<EditorialSection>) {
        setForm((current) => ({
            ...current,
            editorialSections: current.editorialSections.map((section, sectionIndex) =>
                sectionIndex === index ? { ...section, ...patch } : section,
            ),
        }));
    }

    function moveEditorialSection(index: number, direction: -1 | 1) {
        setForm((current) => {
            const nextIndex = index + direction;
            if (nextIndex < 0 || nextIndex >= current.editorialSections.length) return current;
            const editorialSections = [...current.editorialSections];
            const currentSection = editorialSections[index];
            const nextSection = editorialSections[nextIndex];
            if (!currentSection || !nextSection) return current;
            editorialSections[index] = nextSection;
            editorialSections[nextIndex] = currentSection;
            return { ...current, editorialSections };
        });
    }

    if (loading) return <p className="text-sm text-muted-foreground">Loading story…</p>;

    return (
        <form onSubmit={onSubmit} className="mx-auto max-w-4xl space-y-8 pb-24">
            <div className="flex items-center justify-between">
                <h1 className="font-label text-2xl">{isEdit ? "Edit story" : "New story"}</h1>
                <button type="button" onClick={() => navigate("/admin/stories")} className="text-sm text-muted-foreground hover:text-foreground">
                    Cancel
                </button>
            </div>

            {/* Link preview auto-fill */}
            <section className="rounded-lg border border-border bg-muted/20 p-5">
                <label className="text-sm font-semibold">Auto-fill from source URL (optional)</label>
                <div className="mt-2 flex gap-2">
                    <input type="url" placeholder="https://techcrunch.com/..." value={previewUrl} onChange={(e) => setPreviewUrl(e.target.value)}
                        className="flex-1 rounded border border-border bg-background px-3 py-2 text-sm" />
                    <button type="button" onClick={onAutoFill} disabled={linkBusy || !previewUrl.trim()} className="rounded border border-border bg-background px-4 py-2 text-sm font-medium disabled:opacity-50">
                        {linkBusy ? "Fetching…" : "Fetch Data"}
                    </button>
                </div>
            </section>

            {/* CORE CONTENT */}
            <section className="space-y-4">
                <h2 className="border-b border-border pb-2 font-label text-lg">Core Content</h2>
                <Field id="title" label="Headline" error={errors.title} hint="10–180 characters">
                    <input id="title" value={form.title} onChange={(e) => update("title", e.target.value)} className="mt-1 w-full rounded border border-border bg-background px-3 py-2" />
                </Field>
                <Field id="seoTitle" label="SEO Headline (Optional)" hint="Overrides the headline in Google search results">
                    <input id="seoTitle" value={form.seoTitle} onChange={(e) => update("seoTitle", e.target.value)} className="mt-1 w-full rounded border border-border bg-background px-3 py-2" />
                </Field>

                <Field id="summary" label="Subheading" error={errors.summary} hint="40–500 characters">
                    <div className="relative mt-1">
                        <textarea
                            id="summary"
                            rows={3}
                            maxLength={500}
                            value={form.summary}
                            onChange={(e) => update("summary", e.target.value)}
                            className="w-full rounded border border-border bg-background px-3 py-2 pb-6"
                        />
                        <span className={cn(
                            "absolute bottom-2 right-3 text-[10px] font-semibold",
                            form.summary.length > 450 ? "text-amber-500" : "text-muted-foreground",
                            form.summary.length === 500 ? "text-red-500" : ""
                        )}>
                            {form.summary.length} / 500
                        </span>
                    </div>
                </Field>

                <Field id="content" label="News Article" error={errors.content} hint="Required · Up to 50,000 characters. Use blank lines for paragraphs, # for headings, **bold**, - for bullets, and 1. for numbered lists.">
                    <textarea
                        id="content"
                        rows={12}
                        maxLength={50000}
                        value={form.content}
                        onChange={(e) => update("content", e.target.value)}
                        className="mt-1 w-full rounded border border-border bg-background px-3 py-2 font-mono text-sm"
                        placeholder={"A paragraph with **important details**.\n\n## Key development\n\n- First point\n- Second point"}
                    />
                </Field>
                <KeyFactsEditor
                    id="story-key-facts"
                    title="Key facts (optional)"
                    labelText="Label"
                    valueText="Value"
                    addText="Add key fact"
                    removeText="Remove"
                    facts={form.keyFacts}
                    onChange={(keyFacts) => update("keyFacts", keyFacts)}
                    error={errors.keyFacts}
                />
            </section>

            <section className="space-y-4 rounded-lg border border-border bg-muted/10 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h2 className="font-label text-lg">Editorial Sections (Optional)</h2>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Add up to 20 story sections after the introduction. Images are optional and alternate sides on desktop.
                        </p>
                    </div>
                    <button
                        type="button"
                        disabled={form.editorialSections.length >= 20 || uploadingEditorialSection !== null}
                        onClick={() => update("editorialSections", [
                            ...form.editorialSections,
                            { heading: "", text: "", imageUrl: "", imageAlt: "", imageCaption: "" },
                        ])}
                        className="rounded border border-border bg-background px-3 py-2 text-sm font-medium disabled:opacity-50"
                    >
                        Add section
                    </button>
                </div>
                {errors.editorialSections && <p className="text-sm text-signal">{errors.editorialSections}</p>}
                {form.editorialSections.map((section, index) => (
                    <fieldset key={index} className="space-y-3 rounded-lg border border-border bg-background p-4">
                        <legend className="font-semibold">Section {index + 1}{section.imageUrl ? ` · Image ${index % 2 === 0 ? "right" : "left"}` : " · Text only"}</legend>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex gap-2">
                                <button type="button" disabled={index === 0 || uploadingEditorialSection !== null} onClick={() => moveEditorialSection(index, -1)} className="rounded border border-border px-2 py-1 text-xs disabled:opacity-40">
                                    Move up
                                </button>
                                <button type="button" disabled={index === form.editorialSections.length - 1 || uploadingEditorialSection !== null} onClick={() => moveEditorialSection(index, 1)} className="rounded border border-border px-2 py-1 text-xs disabled:opacity-40">
                                    Move down
                                </button>
                                <button type="button" disabled={uploadingEditorialSection !== null} onClick={() => update("editorialSections", form.editorialSections.filter((_, sectionIndex) => sectionIndex !== index))} className="rounded border border-border px-2 py-1 text-xs text-signal disabled:opacity-40">
                                    Remove
                                </button>
                            </div>
                        </div>
                        <Field id={`editorial-heading-${index}`} label="Section heading (optional)">
                            <input id={`editorial-heading-${index}`} maxLength={180} value={section.heading || ""} onChange={(e) => updateEditorialSection(index, { heading: e.target.value })} className="mt-1 w-full rounded border border-border bg-background px-3 py-2" />
                        </Field>
                        <Field id={`editorial-text-${index}`} label="Story text" hint="Up to 2,000 characters; use blank lines between paragraphs.">
                            <textarea id={`editorial-text-${index}`} required={Boolean(section.imageUrl || section.text || section.heading)} maxLength={2000} rows={5} value={section.text} onChange={(e) => updateEditorialSection(index, { text: e.target.value })} className="mt-1 w-full rounded border border-border bg-background px-3 py-2" />
                        </Field>
                        <Field id={`editorial-image-${index}`} label="Image URL (optional)">
                            <div className="mt-1 flex flex-col gap-2 sm:flex-row">
                                <input id={`editorial-image-${index}`} type="url" value={section.imageUrl || ""} onChange={(e) => updateEditorialSection(index, { imageUrl: e.target.value })} placeholder="https://..." className="min-w-0 flex-1 rounded border border-border bg-background px-3 py-2" />
                                <label className={cn(
                                    "cursor-pointer rounded border border-border bg-background px-4 py-2 text-center text-sm font-medium",
                                    (uploading || uploadingEditorialSection !== null) && "cursor-not-allowed opacity-50",
                                )}>
                                    {uploadingEditorialSection === index ? "Uploading…" : "Upload image"}
                                    <input
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        disabled={uploading || uploadingEditorialSection !== null}
                                        onChange={(e) => onEditorialImageUpload(index, e)}
                                        className="hidden"
                                    />
                                </label>
                            </div>
                        </Field>
                        {section.imageUrl?.startsWith("https://") && (
                            <img src={section.imageUrl} alt="" className="max-h-56 w-full rounded object-contain" />
                        )}
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field id={`editorial-alt-${index}`} label="Image alt text (optional)">
                                <input id={`editorial-alt-${index}`} maxLength={300} value={section.imageAlt || ""} onChange={(e) => updateEditorialSection(index, { imageAlt: e.target.value })} className="mt-1 w-full rounded border border-border bg-background px-3 py-2" />
                            </Field>
                            <Field id={`editorial-caption-${index}`} label="Image caption (optional)">
                                <input id={`editorial-caption-${index}`} maxLength={300} value={section.imageCaption || ""} onChange={(e) => updateEditorialSection(index, { imageCaption: e.target.value })} className="mt-1 w-full rounded border border-border bg-background px-3 py-2" />
                            </Field>
                        </div>
                    </fieldset>
                ))}
            </section>

            {/* MEDIA */}
            <section className="space-y-4 rounded-lg border border-border p-5">
                <h2 className="font-label text-lg">Media</h2>
                {form.imageUrl && <img src={form.imageUrl} alt="" className="h-40 w-full rounded object-cover" />}
                <div className="flex flex-col gap-3 sm:flex-row">
                    <input value={form.imageUrl} onChange={(e) => update("imageUrl", e.target.value)} placeholder="https://... (Image URL)"
                        className="flex-1 rounded border border-border bg-background px-3 py-2 text-sm" />
                    <label className="cursor-pointer rounded border border-border bg-background px-4 py-2 text-center text-sm font-medium">
                        {uploading ? "Uploading…" : "Upload Image"}
                        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onUpload} disabled={uploading} className="hidden" />
                    </label>
                </div>
                {errors.imageUrl && <p className="text-xs text-signal">{errors.imageUrl}</p>}
                <input value={form.imageCredit} onChange={(e) => update("imageCredit", e.target.value)} placeholder="Image credit (e.g. Photo: Unsplash)"
                    className="w-full rounded border border-border bg-background px-3 py-2 text-sm" />
            </section>

            {/* METADATA & TAXONOMY */}
            <section className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                <Field id="author" label="Author / Desk">
                    <input id="author" value={form.author} onChange={(e) => update("author", e.target.value)} className="mt-1 w-full rounded border border-border bg-background px-3 py-2" />
                </Field>

                {/* 👇 MULTI-SELECT CATEGORY CHECKBOXES 👇 */}
                <div className="sm:col-span-2">
                    <Field id="categories" label="Categories (Select Multiple)" error={errors.categories}>
                        <div className="mt-2 grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/20 p-4 sm:grid-cols-3">
                            {categories.map((c) => (
                                <label key={c._id} className="flex items-center gap-2 text-sm cursor-pointer hover:text-signal">
                                    <input
                                        type="checkbox"
                                        checked={form.categories.includes(c.slug)}
                                        onChange={(e) => {
                                            const updated = e.target.checked
                                                ? [...form.categories, c.slug]
                                                : form.categories.filter((slug) => slug !== c.slug);
                                            update("categories", updated);
                                        }}
                                        className="h-4 w-4 rounded border-border text-signal focus:ring-signal"
                                    />
                                    {c.name}
                                </label>
                            ))}
                        </div>
                    </Field>
                </div>
                {/* 👆 END OF MULTI-SELECT 👆 */}

                <Field id="tags" label="Tags" hint="Comma-separated, max 8">
                    <input id="tags" value={form.tagsInput} onChange={(e) => update("tagsInput", e.target.value)} placeholder="funding, robotics" className="mt-1 w-full rounded border border-border bg-background px-3 py-2" />
                </Field>
                <Field id="companies" label="Companies Mentioned" hint="Comma-separated">
                    <input id="companies" value={form.companiesInput} onChange={(e) => update("companiesInput", e.target.value)} placeholder="Acme Robotics, Beta Inc" className="mt-1 w-full rounded border border-border bg-background px-3 py-2" />
                </Field>
            </section>

            {/* FUNDING DATA */}
            <section className="grid grid-cols-1 gap-6 rounded-lg border border-border bg-muted/10 p-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                    <h2 className="font-label text-lg">Funding Details (Optional)</h2>
                    <p className="text-sm text-muted-foreground">Populating this will automatically add the story to the Funding Tracker.</p>
                </div>
                <Field id="fundingRound" label="Round">
                    <input id="fundingRound" value={form.fundingRound} onChange={(e) => update("fundingRound", e.target.value)} placeholder="Series A" className="mt-1 w-full rounded border border-border bg-background px-3 py-2" />
                </Field>
                <div className="grid grid-cols-2 gap-4">
                    <Field id="fundingAmountINR" label="Amount (₹)">
                        <input id="fundingAmountINR" value={form.fundingAmountINR} onChange={(e) => update("fundingAmountINR", e.target.value)} placeholder="12 Crore" className="mt-1 w-full rounded border border-border bg-background px-3 py-2" />
                    </Field>
                    <Field id="fundingAmountUSD" label="Amount ($)">
                        <input id="fundingAmountUSD" value={form.fundingAmountUSD} onChange={(e) => update("fundingAmountUSD", e.target.value)} placeholder="$1.5M" className="mt-1 w-full rounded border border-border bg-background px-3 py-2" />
                    </Field>
                </div>
                <Field id="fundingInvestors" label="Lead Investors" hint="Comma-separated" >
                    <input id="fundingInvestors" value={form.fundingInvestors} onChange={(e) => update("fundingInvestors", e.target.value)} placeholder="Sequoia, Accel" className="mt-1 w-full rounded border border-border bg-background px-3 py-2" />
                </Field>
            </section>

            {/* EDITORIAL CONTROLS */}
            <section className="grid grid-cols-1 gap-6 rounded-lg border border-border bg-muted/10 p-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                    <h2 className="font-label text-lg">Editorial Controls</h2>
                </div>
                <Field id="homepageSlot" label="Homepage Slot">
                    <select id="homepageSlot" value={form.homepageSlot} onChange={(e) => update("homepageSlot", e.target.value as FormState["homepageSlot"])} className="mt-1 w-full rounded border border-border bg-background px-3 py-2">
                        <option value="none">None (Default)</option>
                        <option value="top1">Featured Story (Top 1)</option>
                        <option value="top2">Featured Story (Top 2)</option>
                        <option value="lead">Main Hero (Featured News)</option>
                        <option value="top">Top Stories Column</option>
                    </select>
                    <p className="mt-1 text-xs text-muted-foreground">Each featured slot displays one published story; assigning another story replaces its current selection.</p>
                </Field>

                <div className="space-y-3 rounded border border-border p-3">
                    <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={form.isSponsored} onChange={(e) => update("isSponsored", e.target.checked)} />
                        Sponsored Post
                    </label>
                    {form.isSponsored && (
                        <input value={form.sponsorName} onChange={(e) => update("sponsorName", e.target.value)} placeholder="Sponsor Name" className="w-full rounded border border-border bg-background px-3 py-1.5 text-sm" />
                    )}
                </div>

                <Field id="publishedAt" label="News Date/Time" hint="This date appears on the article. Set an earlier date to backdate; future dates schedule publication.">
                    <input id="publishedAt" type="datetime-local" value={form.publishedAt} onChange={(e) => update("publishedAt", e.target.value)} className="mt-1 w-full rounded border border-border bg-background px-3 py-2" />
                </Field>

                <Field id="status" label="Status">
                    <select id="status" value={form.status} onChange={(e) => update("status", e.target.value as FormState["status"])} className="mt-1 w-full rounded border border-border bg-background px-3 py-2">
                        <option value="draft">Draft (hidden)</option>
                        <option value="published">Published (live)</option>
                    </select>
                </Field>

                <Field id="breakingExpiresAt" label="Breaking Expiry" hint="Stop showing in ticker after this time">
                    <input id="breakingExpiresAt" type="datetime-local" value={form.breakingExpiresAt} onChange={(e) => update("breakingExpiresAt", e.target.value)} className="mt-1 w-full rounded border border-border bg-background px-3 py-2" />
                </Field>
            </section>

            {/* FLAGS */}
            <div className="flex gap-6 rounded-lg border border-border p-5">
                <label className="flex items-center gap-2 text-sm font-medium">
                    <input type="checkbox" checked={form.isFeatured} onChange={(e) => update("isFeatured", e.target.checked)} />
                    Featured (Hero fallback)
                </label>
                <label className="flex items-center gap-2 text-sm font-medium">
                    <input type="checkbox" checked={form.isBreaking} onChange={(e) => update("isBreaking", e.target.checked)} />
                    Breaking News
                </label>
            </div>

            <div className="fixed bottom-0 left-0 right-0 border-t border-border bg-background p-4 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
                <div className="mx-auto flex max-w-4xl justify-end gap-3">
                    <button type="button" onClick={() => navigate("/admin/stories")} className="rounded border border-border px-4 py-2 text-sm font-medium">
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={saving || uploading || uploadingEditorialSection !== null}
                        className="rounded bg-foreground px-6 py-2 text-sm font-medium text-background disabled:opacity-60"
                    >
                        {saving ? "Saving…" : uploading || uploadingEditorialSection !== null ? "Uploading image…" : isEdit ? "Update story" : "Create story"}
                    </button>
                </div>
            </div>
        </form>
    );
}

function Field({ id, label, error, hint, children }: {
    id: string; label: string; error?: string | undefined; hint?: string | undefined; children: React.ReactNode;
}) {
    return (
        <div>
            <label htmlFor={id} className="text-sm font-semibold">{label}</label>
            {children}
            {hint && !error && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
            {error && <p className="mt-1 text-xs text-signal">{error}</p>}
        </div>
    );
}