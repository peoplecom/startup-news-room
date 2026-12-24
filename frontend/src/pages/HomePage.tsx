import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { BreakingBar } from "@/components/BreakingBar";
import { CategoryBlock } from "@/components/CategoryBlock";
import { Container } from "@/components/Container";
import { HomeSEO } from "@/components/HomeSEO";
import { Newsletter } from "@/components/Newsletter";
import { SectionHeader } from "@/components/SectionHeader";
import { TranslatedText } from "@/components/TranslatedText";
import { TranslatedHighlightedText } from "@/components/TranslatedHighlightedText";
import { ErrorState, GridSkeleton, LeadSkeleton, RowSkeleton } from "@/components/States";
import { StoryLink, StoryMeta } from "@/components/StoryBits";
import { StoryCard } from "@/components/StoryCard";
import { StoryImage } from "@/components/StoryImage";
import { StoryRow } from "@/components/StoryRow";
import { TopNewsCarousel } from "@/components/TopNewsCarousel";
import { categories as staticCategories } from "@/data/categories"; // Fallback for category blocks
import {
  getBreakingStories,
  getFeaturedStory,
  getHomepageFeatureStories,
  getStories,
  getTopStories,
} from "@/lib/api";
import { formatTimeShort } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import type { Story } from "@/types/story";
import { getCategoryLabel } from "@/i18n/categoryLabel";

function LeadStory({ story }: { story: Story }) {
  const { t } = useTranslation();
  const entrance = {
    initial: { opacity: 0, y: 12 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] as const },
  };
  const primaryCategory = story.categories?.[0] || "news";

  return (
    <article className="group relative">
      <motion.div {...entrance}>
        <div className="homepage-main-hero">
          <StoryLink story={story} className="block">
            <StoryImage
              src={story.imageUrl}
              alt={story.title}
              ratio="16/9"
              priority
              zoom={false}
              badge={story.isBreaking ? t("breaking") : undefined}
              className="rounded-none ring-0"
            />
          </StoryLink>
        </div>
        <div className="mt-4">
          <span className="font-label text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {getCategoryLabel(primaryCategory, t)}
          </span>
          <h2 className="headline mt-1.5 max-w-4xl text-[clamp(1.75rem,3.2vw,2.75rem)] font-bold leading-[1.12] tracking-[-0.02em] text-foreground">
            <StoryLink story={story}>
              <span className="link-underline"><TranslatedHighlightedText text={story.title} /></span>
            </StoryLink>
          </h2>
          <p className="mt-2 line-clamp-3 max-w-[65ch] text-base leading-relaxed text-muted-foreground sm:text-lg">
            <TranslatedText text={story.summary} />
          </p>
          <div className="mt-3 border-t border-border pt-3">
            <StoryMeta story={story} readTime />
          </div>
        </div>
      </motion.div>
    </article>
  );
}

function FeaturedTopCard({ story }: { story: Story }) {
  const { t } = useTranslation();
  const primaryCategory = story.categories?.[0] || "news";

  return (
    <article className="group relative min-w-0">
      <StoryLink story={story} className="block h-full">
        <StoryImage
          src={story.imageUrl}
          alt={story.title}
          ratio="16/9"
          badge={story.isBreaking ? t("breaking") : undefined}
        />
        <span className="font-label mt-2 block text-[0.6875rem] font-semibold uppercase tracking-wide text-muted-foreground">
          {getCategoryLabel(primaryCategory, t)}
        </span>
        <h3 className="headline mt-1 line-clamp-2 text-sm font-bold leading-snug text-foreground sm:text-base">
          <TranslatedHighlightedText text={story.title} />
        </h3>
        <StoryMeta story={story} className="mt-2 text-xs" />
      </StoryLink>
    </article>
  );
}

function TrendingList({ stories }: { stories: Story[] }) {
  const { t } = useTranslation();
  if (!stories || stories.length === 0) return null;
  return (
    <section aria-label={t("home.trending")}>
      <SectionHeader title={t("home.trending")} />
      <ol className="divide-y divide-border">
        {stories.map((story, idx) => (
          <li key={story._id} className="group relative flex items-center gap-4 py-3.5">
            <span className="w-8 shrink-0 text-[2rem] font-bold leading-none tabular-nums text-signal" aria-hidden>{String(idx + 1).padStart(2, "0")}</span>
            <div className="min-w-0 flex-1">
              <h3 className="headline line-clamp-2 text-[0.9375rem] font-[650] leading-[1.3] text-foreground">
                <StoryLink story={story}><span className="link-underline"><TranslatedHighlightedText text={story.title} /></span></StoryLink>
              </h3>
              <div className="mt-1.5"><StoryMeta story={story} /></div>
            </div>
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-[6px]"><StoryImage src={story.imageUrl} alt={story.title} ratio="1/1" /></div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function LatestUpdatesFeed({ stories }: { stories: Story[] }) {
  const { t } = useTranslation();
  if (!stories || stories.length === 0) return null;
  return (
    <section aria-label={t("home.latestUpdates")}>
      <SectionHeader title={t("home.latestUpdates")} actionLabel={t("home.viewAll")} actionHref="/archive" />
      <ul className="divide-y divide-border">
        {stories.map((story) => (
          <li key={story._id} className="group relative flex items-baseline gap-3 py-3.5">
            <span className="w-16 shrink-0 text-[0.8125rem] font-semibold tabular-nums text-signal">{formatTimeShort(story.publishedAt)}</span>
            <div className="min-w-0 flex-1">
              <h3 className="headline line-clamp-2 text-[0.9375rem] font-normal leading-[1.35] text-foreground">
                <StoryLink story={story}><span className="link-underline"><TranslatedHighlightedText text={story.title} /></span></StoryLink>
              </h3>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function HomePage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const region = searchParams.get("region") || undefined;

  const breaking = useApi(getBreakingStories, []);
  const featured = useApi(getFeaturedStory, []);
  const homepageFeatures = useApi(getHomepageFeatureStories, []);
  const top = useApi(getTopStories, []);
  const latest = useApi(() => getStories({ limit: 50, ...(region ? { region } : {}) }), [region]);

  const mainHeroStory = featured.data ?? latest.data?.items[0];
  const topFeatureStories = useMemo(() => {
    const assigned = [homepageFeatures.data?.top1 ?? null, homepageFeatures.data?.top2 ?? null];
    const excluded = new Set<string>([
      ...(mainHeroStory ? [mainHeroStory._id] : []),
      ...assigned.flatMap((story) => story ? [story._id] : []),
      ...(top.data ?? []).map((story) => story._id),
    ]);
    const fallbackStories = (latest.data?.items ?? []).filter((story) => !excluded.has(story._id));

    return assigned.map((story) => {
      if (story) return story;
      const fallback = fallbackStories.find((candidate) => !excluded.has(candidate._id));
      if (fallback) excluded.add(fallback._id);
      return fallback ?? null;
    }).filter((story): story is Story => story !== null);
  }, [homepageFeatures.data, latest.data, mainHeroStory, top.data]);

  const { pool, updates } = useMemo(() => {
    const allLatest = latest.data?.items ?? [];
    const map = new Map<string, Story>();
    const excludedIds = new Set(topFeatureStories.map((story) => story._id));

    // Create ONE master pool of unique stories
    if (mainHeroStory) map.set(mainHeroStory._id, mainHeroStory);
    top.data?.forEach((s) => { if (!excludedIds.has(s._id) && !map.has(s._id)) map.set(s._id, s); });
    allLatest.forEach((s) => { if (!excludedIds.has(s._id) && !map.has(s._id)) map.set(s._id, s); });

    const fullPool = Array.from(map.values());

    // Sort updates chronologically for the Latest Updates feed
    const sortedUpdates = [...allLatest]
      .sort((a, b) => +new Date(b.publishedAt) - +new Date(a.publishedAt))
      .slice(0, 6);

    return { pool: fullPool, updates: sortedUpdates };
  }, [mainHeroStory, top.data, latest.data, topFeatureStories]);

  // Slice the unique pool so nothing repeats
  const leadStory = mainHeroStory ?? pool[0];
  const topStoriesRows = pool.slice(1, 6);      // Next 5
  const carouselStories = pool.slice(6, 18);    // Next 12
  const latestGridStories = pool.slice(18, 30); // Next 12

  // Fallback: If we have fewer than 30 stories, just use the end of the pool for Trending
  const trendingStories = pool.length > 30
    ? pool.slice(30, 35)
    : (latest.data?.items ?? []).slice(0, 5);

  const topicCategories = staticCategories.slice(0, 4);

  return (
    <>
      <HomeSEO {...(latest.data?.items ? { latestArticles: latest.data.items } : {})} />
      <h1 className="sr-only">Startup News Room: Indian startup, funding and technology news</h1>
      <BreakingBar stories={breaking.data} />
      <Container className="py-4 sm:py-6">
        <div className="homepage-hero-top">
          <section aria-label={t("home.featured")} className="homepage-featured-top">
            <SectionHeader title={t("home.featured")} className="min-h-10 items-start" />
            <div className="homepage-featured-top-cards">
              {topFeatureStories.map((story) => (
                <FeaturedTopCard key={story._id} story={story} />
              ))}
            </div>
          </section>
          <TopNewsCarousel
            stories={carouselStories.length > 0 ? carouselStories : undefined}
            className="homepage-top-carousel"
          />
        </div>
      </Container>

      <Container>
        {latest.error ? (
          <div className="py-16"><ErrorState onRetry={latest.retry} /></div>
        ) : latest.loading && pool.length === 0 ? (
          <div className="py-8 space-y-12">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="lg:col-span-8"><LeadSkeleton /></div>
              <div className="space-y-4 lg:col-span-4">
                <SectionHeader title={t("home.topStories")} />
                {Array.from({ length: 4 }).map((_, i) => <RowSkeleton key={i} />)}
              </div>
            </div>
            <GridSkeleton count={8} columns={4} />
          </div>
        ) : (
          <>
            <section aria-label={t("home.featuredNews")} style={{ paddingTop: "clamp(24px, 3vw, 40px)" }} className="border-b border-border pb-12">
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start lg:gap-8">
                {leadStory && (
                  <div className="lg:col-span-8">
                    <SectionHeader title={t("home.featuredNews")} />
                    <LeadStory story={leadStory} />
                  </div>
                )}
                <div className="flex flex-col lg:col-span-4">
                  <SectionHeader title={t("home.topStories")} />
                  <div className="homepage-top-stories-list flex flex-col">
                    {topStoriesRows.map((s) => <StoryRow key={s._id} story={s} />)}
                  </div>
                </div>
              </div>
            </section>

            <section aria-label={t("home.latestNews")} style={{ paddingTop: "var(--section-gap)" }} className="border-b border-border pb-12">
              <div className="mb-6 flex flex-wrap items-baseline justify-between gap-4">
                <div className="flex items-center gap-3">
                  <SectionHeader title={t("home.latestNews")} className="mb-0" />
                </div>
                <Link to="/archive" className="text-sm font-semibold text-muted-foreground transition-colors duration-200 hover:text-signal">
                  {t("home.viewAll")}
                </Link>
              </div>

              <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {latestGridStories.map((s) => <StoryCard key={s._id} story={s} />)}
              </div>
            </section>

            <section aria-label={`${t("home.trending")} & ${t("home.latestUpdates")}`} style={{ paddingTop: "var(--section-gap)" }} className="border-b border-border pb-12">
              <div className="grid grid-cols-1 gap-y-12 lg:grid-cols-2 lg:gap-x-16">
                <div><TrendingList stories={trendingStories} /></div>
                <div className="lg:border-l lg:border-border lg:pl-16"><LatestUpdatesFeed stories={updates} /></div>
              </div>
            </section>

            <div className="space-y-6">
              {topicCategories.map((cat, idx) => <CategoryBlock key={cat.slug} category={cat} layout={idx % 2 === 0 ? "A" : "B"} />)}
            </div>
          </>
        )}
      </Container>
      <Newsletter />
    </>
  );
}