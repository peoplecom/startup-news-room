import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import {
    contactLimiter,
    newsSubmissionLimiter,
    newsletterLimiter,
} from '../middleware/rateLimits.js';
import {
    contactSchema,
    listStoriesQuerySchema,
    newsSubmissionSchema,
    slugParamSchema,
    subscribeSchema,
    unsubscribeQuerySchema,
} from '../validators/public.validators.js';
import {
    getRelated,
    getStory,
    listBreaking,
    listFeatured,
    listHomepageFeatureStories,
    listStories,
    listTop,
} from '../controllers/story.controller.js';
import { listCategories } from '../controllers/category.controller.js';
import {
    subscribeHandler,
    unsubscribeHandler,
} from '../controllers/newsletter.controller.js';
import { contactHandler } from '../controllers/contact.controller.js';
import { submitNews } from '../controllers/newsSubmission.controller.js';
import { upload } from '../controllers/admin.upload.controller.js';
import { getNewsSitemap, getSitemap, getRss } from '../controllers/seo.controller.js';
import { translateHandler } from '../controllers/translate.controller.js';
import { z } from 'zod';
import { requireAutomationKeyForSince } from '../middleware/automationAuth.js';
import { automationLimiter } from '../middleware/rateLimits.js';

const limitSinceRequests: import('express').RequestHandler = (req, res, next) => {
    if (req.query.since === undefined) return next();
    return automationLimiter(req, res, next);
};

const router = Router();

// Cache public GETs at the CDN.
router.use((req, res, next) => {
    if (req.method === 'GET') {
        res.set(
            'Cache-Control',
            req.path === '/stories' || req.path.startsWith('/stories/')
                ? 'no-store'
                : 'public, s-maxage=60, stale-while-revalidate=300',
        );
    }
    next();
});

// SEO Routes
router.get('/sitemap.xml', getSitemap);
router.get('/news-sitemap.xml', getNewsSitemap);
router.get('/rss.xml', getRss);

// Order matters: specific routes before /stories/:slug
router.get('/stories/featured', listFeatured);
router.get('/stories/featured-slots', listHomepageFeatureStories);
router.get('/stories/top', listTop);
router.get('/stories/breaking', listBreaking);
router.get(
    '/stories',
    limitSinceRequests,
    requireAutomationKeyForSince,
    validate({ query: listStoriesQuerySchema }),
    listStories,
);
router.get('/stories/:slug/related', validate({ params: slugParamSchema }), getRelated);
router.get('/stories/:slug', validate({ params: slugParamSchema }), getStory);

router.get('/categories', listCategories);

router.post(
    '/newsletter/subscribe',
    newsletterLimiter,
    validate({ body: subscribeSchema }),
    subscribeHandler,
);
router.get(
    '/newsletter/unsubscribe',
    validate({ query: unsubscribeQuerySchema }),
    unsubscribeHandler,
);

router.post('/contact', contactLimiter, validate({ body: contactSchema }), contactHandler);
router.post(
    '/news-submissions',
    newsSubmissionLimiter,
    upload.single('image'),
    validate({ body: newsSubmissionSchema }),
    submitNews,
);

// Translation Route
const translateSchema = z.object({
    text: z.string().min(1).max(50000),
    targetLang: z.enum(['hi', 'kn', 'te']),
}).strict();

router.post('/translate', validate({ body: translateSchema }), translateHandler);

export default router;