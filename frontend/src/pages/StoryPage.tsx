import { Link, useParams } from "react-router-dom";
import { Check, Link2, Linkedin, MessageCircle } from "lucide-react";
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Helmet } from "react-helmet-async";
import { toast } from "sonner";
import { btnPrimary } from "@/components/Buttons";
import { Container } from "@/components/Container";
import { ScrollProgress } from "@/components/Motion";
import { TranslatedText } from "@/components/TranslatedText";
import { TranslatedHtml } from "@/components/TranslatedHtml";
import { Reveal, RevealGroup, RevealItem } from "@/components/Reveal";
import { SectionLabel } from "@/components/StoryBits";
import { StoryCard } from "@/components/StoryCard";
import { GridSkeleton } from "@/components/States";
import { getRelatedStories, getStories, getStoryBySlug } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { trackEvent } from "@/lib/analytics";
import type { Story } from "@/types/story";
import { TranslatedHighlightedText } from "@/components/TranslatedHighlightedText";
import { getCategoryLabel } from "@/i18n/categoryLabel";
import { SITE_URL } from "@/lib/site";

const shareBtn =
  "inline-flex h-11 w-11 items-center justify-center rounded-[4px] border border-border transition-colors duration-200 hover:border-foreground hover:text-signal";

interface ArticleHeading {
  id: string;
  text: string;
}

function normalizeArticleText(value: string): string {
  const parsed = new DOMParser().parseFromString(value, "text/html");
  return (parsed.body.textContent || "").replace(/\s+/g, " ").trim().toLocaleLowerCase();
}

function removeEditorStyles(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>("[style]").forEach((element) => {
    element.style.removeProperty("font");
    element.style.removeProperty("font-family");
    element.style.removeProperty("font-size");
    element.style.removeProperty("color");
    element.style.removeProperty("width");
    if (!element.style.cssText) element.removeAttribute("style");
  });
}

function cleanArticleHtml(content: string): string {
  const parsed = new DOMParser().parseFromString(content, "text/html");
  removeEditorStyles(parsed.body);
  return parsed.body.innerHTML;
}

function prepareArticleContent(
  content: string,
  summary: string,
): { html: string; headings: ArticleHeading[] } {
  const parsed = new DOMParser().parseFromString(content, "text/html");
  removeEditorStyles(parsed.body);

  const firstParagraph = parsed.body.querySelector("p");
  if (
    firstParagraph &&
    normalizeArticleText(firstParagraph.innerHTML) === normalizeArticleText(summary)
  ) {
    firstParagraph.remove();
  } else if (
    !firstParagraph &&
    normalizeArticleText(parsed.body.innerHTML) === normalizeArticleText(summary)
  ) {
    parsed.body.replaceChildren();
  }

  const headings = Array.from(parsed.body.querySelectorAll("h2")).flatMap((heading, index) => {
    const text = heading.textContent?.trim();
    if (!text) return [];
    const id = `article-heading-${index + 1}`;
    heading.id = id;
    return [{ id, text }];
  });

  return { html: parsed.body.innerHTML, headings };
}

function ShareRow({ story }: { story: Story }) {
  const { t } = useTranslation();
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => setUrl(window.location.href), []);
  const enc = encodeURIComponent;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="font-label mr-2 text-sm text-muted-foreground">{t("story.share")}</span>
      <button
        type="button"
        aria-label={t("story.copyLink")}
        className={shareBtn}
        onClick={async () => {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          toast.success(t("story.linkCopied"));
          trackEvent("share", "copy_link", story.title);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
      </button>
      <a
        className={shareBtn}
        aria-label={t("story.shareOn", { network: "X" })}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => trackEvent("share", "x_twitter", story.title)}
        href={`https://x.com/intent/post?url=${enc(url)}&text=${enc(story.title)}`}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 fill-current">
          <path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.473l8.6-9.83L0 1.154h7.594l5.243 6.932zm-1.291 19.49h2.039L6.486 3.24H4.298z" />
        </svg>
      </a>
      <a
        className={shareBtn}
        aria-label={t("story.shareOn", { network: "LinkedIn" })}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => trackEvent("share", "linkedin", story.title)}
        href={`https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}`}
      >
        <Linkedin className="h-4 w-4" />
      </a>
      <a
        className={shareBtn}
        aria-label={t("story.shareOn", { network: "WhatsApp" })}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => trackEvent("share", "whatsapp", story.title)}
        href={`https://wa.me/?text=${enc(`${story.title} ${url}`)}`}
      >
        <MessageCircle className="h-4 w-4" />
      </a>
    </div>
  );
}

export function StoryPage({ story }: { story: Story }) {
  const { t } = useTranslation();
  const related = useApi(() => getRelatedStories(story.slug), [story.slug]);
  const latest = useApi(() => getStories({ limit: 10 }), []);
  const articleContent = useMemo(
    () => prepareArticleContent(story.content || "", story.summary),
    [story.content, story.summary],
  );
  const editorialHeadings = (story.editorialSections || []).flatMap((section, index) =>
    section.heading?.trim()
      ? [{ id: `editorial-section-${index}`, text: section.heading.trim() }]
      : [],
  );
  const articleHeadings = [...articleContent.headings, ...editorialHeadings];
  const latestStories =
    related.data || related.error
      ? (latest.data?.items || [])
          .filter(
            (item) =>
              item.slug !== story.slug &&
              !related.data?.some((relatedStory) => relatedStory.slug === item.slug),
          )
          .slice(0, 5)
      : [];
  const bylineItems: ReactNode[] = [];
  if (story.author) {
    bylineItems.push(
      <span key="author" className="font-semibold text-foreground">
        {story.author}
      </span>,
    );
  }
  if (story.publishedAt) {
    bylineItems.push(
      <time key="publishedAt" dateTime={story.publishedAt} suppressHydrationWarning>
        {formatDate(story.publishedAt)}
      </time>,
    );
  }
  if (story.readTime > 0) {
    bylineItems.push(<span key="readTime">{t("story.minRead", { count: story.readTime })}</span>);
  }

  useEffect(() => {
    document.title = `${story.title} | Startup News Room`;
  }, [story.title]);

  // 👇 SAFE CATEGORY FALLBACK 👇
  const primaryCategory = story.categories?.[0] || story.category || "";

  const pageUrl = `${SITE_URL}/news/${story.slug}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: story.title,
    image: [story.imageUrl],
    datePublished: story.publishedAt,
    dateModified: story.publishedAt,
    author: [{ "@type": "Organization", name: story.author || "SNR Desk" }],
    publisher: {
      "@type": "Organization",
      name: "Startup News Room",
      logo: { "@type": "ImageObject", url: `${SITE_URL}/startup_news_room_logo.jpg` },
    },
    description: story.summary,
  };

  return (
    <>
      <Helmet>
        <title>{story.title} | Startup News Room</title>
        <meta name="description" content={story.summary} />
        <meta name="robots" content="index, follow" />
        <link rel="canonical" href={pageUrl} />
        <meta property="og:type" content="article" />
        <meta property="og:title" content={story.title} />
        <meta property="og:description" content={story.summary} />
        <meta property="og:image" content={story.imageUrl} />
        <meta property="og:url" content={pageUrl} />
        <meta property="og:site_name" content="Startup News Room" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={story.title} />
        <meta name="twitter:description" content={story.summary} />
        <meta name="twitter:image" content={story.imageUrl} />
        <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>
      </Helmet>

      <ScrollProgress />
      <article>
        <Container className="news-article-container pt-8 lg:pt-12">
          <div className="news-article-layout">
            <div className="news-article-main min-w-0">
              <nav aria-label="Breadcrumb" className="text-[0.8125rem] text-muted-foreground">
                <ol className="flex flex-wrap items-center gap-1.5">
                  <li>
                    <Link to="/" className="hover:text-signal">
                      {t("story.breadcrumbHome")}
                    </Link>
                  </li>
                  {primaryCategory && (
                    <>
                      <li aria-hidden>/</li>
                      <li>
                        <Link to={`/category/${primaryCategory}`} className="hover:text-signal">
                          {getCategoryLabel(primaryCategory, t)}
                        </Link>
                      </li>
                    </>
                  )}
                </ol>
              </nav>
              <Reveal>
                {story.isBreaking && (
                  <span className="font-label mt-5 inline-flex text-[0.8125rem] font-semibold text-signal">
                    {t("breaking")}
                  </span>
                )}
                <h1 className="headline news-article-headline mt-4">
                  <TranslatedHighlightedText text={story.title} />
                </h1>
                <p className="mt-4 text-xl leading-relaxed text-muted-foreground">
                  <TranslatedText text={story.summary} />
                </p>
              </Reveal>
              <div className="mt-6 flex flex-col gap-4 border-y border-border py-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                {bylineItems.length > 0 && (
                  <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-muted-foreground">
                    {bylineItems.map((item, index) => (
                      <Fragment key={index}>
                        {index > 0 && <span aria-hidden>·</span>}
                        {item}
                      </Fragment>
                    ))}
                  </p>
                )}
                <ShareRow story={story} />
              </div>

              {articleHeadings.length >= 3 && (
                <details className="news-article-toc mt-5 rounded border border-border px-4 py-3">
                  <summary className="cursor-pointer font-label font-semibold">
                    {t("story.atAGlance")}
                  </summary>
                  <nav aria-label={t("story.atAGlance")} className="mt-3">
                    <ol className="space-y-2">
                      {articleHeadings.map((heading) => (
                        <li key={heading.id}>
                          <a
                            href={`#${heading.id}`}
                            className="text-sm text-muted-foreground hover:text-foreground"
                          >
                            <TranslatedText text={heading.text} />
                          </a>
                        </li>
                      ))}
                    </ol>
                  </nav>
                </details>
              )}

              {story.imageUrl && (
                <figure className="mt-8">
                  <img
                    src={story.imageUrl}
                    alt={story.title}
                    loading="eager"
                    fetchPriority="high"
                    decoding="async"
                    className="news-article-hero-image"
                  />
                  {story.imageCredit && (
                    <figcaption className="mt-2 text-[0.8125rem] text-muted-foreground">
                      {story.imageCredit}
                    </figcaption>
                  )}
                </figure>
              )}

              {articleContent.html.trim() &&
                (articleContent.html.includes("<") ? (
                  <TranslatedHtml html={articleContent.html} className="news-article-body mt-8" />
                ) : (
                  <p className="news-article-body mt-8">
                    <TranslatedText text={articleContent.html} />
                  </p>
                ))}

              {story.editorialSections?.map((section, index) => (
                <section
                  key={`${index}-${section.imageUrl || "text"}`}
                  className={`news-article-editorial mt-10 ${section.imageUrl ? "has-image" : ""}`}
                  aria-labelledby={section.heading ? `editorial-section-${index}` : undefined}
                >
                  {section.imageUrl && (
                    <figure
                      className={`news-article-editorial-image image-${index % 2 === 0 ? "right" : "left"}`}
                    >
                      <img
                        src={section.imageUrl}
                        alt={section.imageAlt || section.heading || story.title}
                        loading="lazy"
                        decoding="async"
                        className="block h-auto w-full rounded-[6px]"
                      />
                      {section.imageCaption && (
                        <figcaption className="mt-2 text-sm text-muted-foreground">
                          {section.imageCaption}
                        </figcaption>
                      )}
                    </figure>
                  )}
                  <div className="news-article-editorial-copy">
                    {section.heading && (
                      <h2
                        id={`editorial-section-${index}`}
                        className="headline text-2xl md:text-3xl"
                      >
                        {section.heading}
                      </h2>
                    )}
                    <TranslatedHtml
                      html={cleanArticleHtml(section.text)}
                      className={`news-article-body ${section.heading ? "mt-3" : ""}`}
                    />
                  </div>
                </section>
              ))}

              {story.keyFacts && story.keyFacts.length > 0 && (
                <section
                  aria-labelledby="key-facts-heading"
                  className="mt-8 rounded-r-lg border border-border border-l-4 border-l-signal bg-surface-alt p-5 sm:p-7"
                >
                  <h2 id="key-facts-heading" className="font-label text-xl">
                    {t("story.atAGlance")}
                  </h2>
                  <dl className="mt-4 grid gap-4 sm:grid-cols-2">
                    {story.keyFacts.map((fact, index) => (
                      <div key={`${fact.label}-${index}`} className="border-t border-border pt-3">
                        <dt className="text-sm text-muted-foreground">{fact.label}</dt>
                        <dd className="mt-1 font-semibold">{fact.value}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}

              {story.tags && story.tags.length > 0 && (
                <ul className="news-article-tags mt-8 flex flex-wrap gap-2">
                  {story.tags.map((tag) => (
                    <li
                      key={tag}
                      className="font-label rounded-[2px] border border-border px-2.5 py-1 text-xs text-muted-foreground"
                    >
                      {tag}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <aside className="news-article-sidebar">
              {latestStories.length > 0 && (
                <section aria-labelledby="article-latest-heading">
                  <h2 id="article-latest-heading" className="font-label text-lg font-semibold">
                    {t("home.latestNews")}
                  </h2>
                  <ol className="news-article-latest-grid mt-4">
                    {latestStories.map((item, index) => {
                      const hasThumbnail = Boolean(item.imageUrl);
                      return (
                        <li key={item._id}>
                          <Link
                            to={`/news/${item.slug}`}
                            className={`news-article-latest-item headline text-base leading-snug hover:text-signal ${hasThumbnail ? "has-thumbnail" : ""} ${hasThumbnail && index % 2 === 1 ? "image-first" : ""}`}
                          >
                            <span className="news-article-latest-title">
                              <TranslatedHighlightedText text={item.title} />
                            </span>
                            {hasThumbnail && (
                              <img
                                src={item.imageUrl}
                                alt=""
                                width={176}
                                height={116}
                                loading="lazy"
                                decoding="async"
                                className="news-article-latest-thumbnail"
                              />
                            )}
                          </Link>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              )}

              <section className="news-article-newsletter rounded border border-border bg-surface-alt p-5">
                <h2 className="font-label text-lg font-semibold">{t("newsletter.title")}</h2>
                <p className="mt-2 text-sm text-muted-foreground">{t("newsletter.eyebrow")}</p>
                <Link
                  to="/#newsletter"
                  className="mt-4 inline-flex min-h-11 items-center rounded bg-foreground px-4 text-sm font-semibold text-background hover:bg-signal"
                >
                  {t("header.subscribe")}
                </Link>
              </section>
            </aside>
          </div>
        </Container>
      </article>

      {(related.data === undefined || related.data.length > 0) && (
        <Container>
          <section className="section-y" aria-labelledby="related">
            <SectionLabel>
              <span id="related">{t("story.relatedStories")}</span>
            </SectionLabel>
            {related.data ? (
              <RevealGroup className="news-article-related-grid grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2">
                {related.data.map((s) => (
                  <RevealItem key={s._id} className="h-full">
                    <StoryCard story={s} size="lg" />
                  </RevealItem>
                ))}
              </RevealGroup>
            ) : (
              <GridSkeleton count={4} />
            )}
          </section>
        </Container>
      )}
    </>
  );
}

export function StoryPageWrapper() {
  const { t } = useTranslation();
  const { slug } = useParams<{ slug: string }>();
  const { data: story, loading, error } = useApi(() => getStoryBySlug(slug!), [slug]);

  if (loading) {
    return (
      <Container className="section-y !pt-12">
        <GridSkeleton count={1} />
      </Container>
    );
  }

  if (error || !story) {
    return (
      <Container className="section-y !pt-12 text-center">
        <h1 className="headline text-3xl">{t("errors.storyNotFound")}</h1>
        <p className="mt-2 text-muted-foreground">{t("errors.storyNotFoundBody")}</p>
        <Link to="/" className={btnPrimary("mt-6")}>
          {t("errors.backHome")}
        </Link>
      </Container>
    );
  }

  return <StoryPage story={story} />;
}
