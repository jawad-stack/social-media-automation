import { getEnv } from '../../config/env.js';
import { getPrisma } from '../../config/prisma.js';
import { AppError, BadRequestError, NotFoundError, UnauthorizedError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';
import { computeContentHash } from '../../utils/textSimilarity.js';
import {
  generateBrandCarousel,
  generateBrandGraphicCard,
  generateBrandStory,
  generateBrandVideoScript,
  generateKaagazStorySpec,
  generateKaagazTopicIdeas,
} from '../ai/ai.service.js';
import { getBrandById } from '../brands/brands.service.js';
import { sanitizeContentForClient } from '../content/content.service.js';
import { recordActivity } from '../logs/logs.service.js';
import { verifySignedMediaParams } from '../meta/meta.service.js';
import {
  renderCarouselPdfBuffer,
  renderCarouselSlidePngBuffer,
  renderGraphicCardPngBuffer,
  renderStoryCardPngBuffer,
} from './media.renderer.js';
import {
  buildClickbaitThumbnailSvg,
  encodePngBufferToJpegBuffer,
  renderClickbaitThumbnailPngBuffer,
} from './thumbnail.renderer.js';
import { renderShortVideoMp4Buffer } from './video.renderer.js';

const MAX_UPLOAD_BYTES = 2.5 * 1024 * 1024;
const ALLOWED_IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);

function sanitizeAssetMetadata(asset) {
  if (!asset) return null;
  const { binaryData: _bytes, ...meta } = asset;
  return meta;
}

function slugifyFileName(title, ext) {
  const base = String(title || 'linkedin-asset')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50);
  return `${base || 'linkedin-asset'}.${ext}`;
}

/**
 * Generate a complete AI Carousel (caption + slides + PDF binary) and save it as a DRAFT Content + MediaAsset.
 */
export async function generateCarouselPost(
  userId,
  { brandId, pillar, topic, slideCount = 5, language = 'EN', socialAccountId, agentic = false, async: isAsync = false },
  deps = {}
) {
  if (agentic) {
    const { startAgenticGeneration } = await import('../agent-pipeline/agentPipeline.service.js');
    return startAgenticGeneration(
      userId,
      { format: 'CAROUSEL', brandId, pillar, topic, slideCount, language, socialAccountId, async: isAsync },
      deps
    );
  }
  const prisma = deps.prisma || getPrisma();
  const brand = await getBrandById(userId, brandId, prisma);
  let targetAccountId = brand.defaultAccountId;
  let targetPlatform = 'LINKEDIN';
  if (socialAccountId) {
    const acc = await prisma.socialAccount.findFirst({ where: { id: socialAccountId, userId } });
    if (acc) {
      targetAccountId = acc.id;
      targetPlatform = acc.platform;
    }
  }

  const { carousel, model } = await generateBrandCarousel(
    { brand, pillar, topic, slideCount, language },
    deps
  );

  const pdfBuffer = await renderCarouselPdfBuffer({
    eyebrow: carousel.eyebrow,
    carouselTitle: carousel.carouselTitle,
    highlightPhrase: carousel.highlightPhrase,
    subtitle: carousel.subtitle,
    brandName: brand.brandType === 'PERSONAL' ? 'Jawad Iqbal' : brand.name,
    authorSubtitle: brand.description,
    brandType: brand.brandType,
    slides: carousel.slides,
  });

  const created = await prisma.$transaction(async (tx) => {
    const content = await tx.content.create({
      data: {
        brandId: brand.id,
        socialAccountId: targetAccountId,
        targetPlatform,
        title: carousel.title,
        hook: carousel.hook,
        body: carousel.body,
        hashtags: carousel.hashtags,
        contentPillar: carousel.contentPillar,
        contentType: 'CAROUSEL',
        language,
        status: 'DRAFT',
        aiGenerated: true,
        aiModel: model,
        aiReasoning: carousel.reasoning,
        contentHash: computeContentHash(carousel.body),
      },
    });

    const asset = await tx.mediaAsset.create({
      data: {
        contentId: content.id,
        assetType: 'CAROUSEL_PDF',
        title: carousel.carouselTitle,
        fileName: slugifyFileName(carousel.carouselTitle, 'pdf'),
        mimeType: 'application/pdf',
        sizeBytes: pdfBuffer.length,
        slideData: {
          eyebrow: carousel.eyebrow,
          carouselTitle: carousel.carouselTitle,
          highlightPhrase: carousel.highlightPhrase,
          subtitle: carousel.subtitle,
          slides: carousel.slides,
        },
        binaryData: pdfBuffer,
      },
    });

    return { content, asset };
  });

  await recordActivity(
    {
      userId,
      action: 'AI_CAROUSEL_GENERATED',
      entityType: 'Content',
      entityId: created.content.id,
      metadata: { brandId: brand.id, slideCount: carousel.slides.length, sizeBytes: pdfBuffer.length },
    },
    prisma
  );

  return {
    item: {
      ...sanitizeContentForClient(created.content),
      mediaAsset: sanitizeAssetMetadata(created.asset),
    },
  };
}

/**
 * Generate an AI Graphic Card (caption + card layout + 1200x1200 PNG) and save it as a DRAFT Content + MediaAsset.
 */
export async function generateGraphicCardPost(
  userId,
  { brandId, pillar, topic, language = 'EN', socialAccountId, platformStyle = 'DEFAULT', agentic = false, async: isAsync = false },
  deps = {}
) {
  if (agentic) {
    const { startAgenticGeneration } = await import('../agent-pipeline/agentPipeline.service.js');
    return startAgenticGeneration(
      userId,
      { format: 'GRAPHIC', brandId, pillar, topic, language, socialAccountId, async: isAsync },
      deps
    );
  }
  const prisma = deps.prisma || getPrisma();
  const brand = await getBrandById(userId, brandId, prisma);
  let targetAccountId = brand.defaultAccountId;
  let targetPlatform = 'LINKEDIN';
  if (socialAccountId) {
    const acc = await prisma.socialAccount.findFirst({ where: { id: socialAccountId, userId } });
    if (acc) {
      targetAccountId = acc.id;
      targetPlatform = acc.platform;
    }
  }

  const { graphic, model } = await generateBrandGraphicCard(
    { brand, pillar, topic, language, platformStyle },
    deps
  );

  const pngBuffer = renderGraphicCardPngBuffer({
    card: graphic.card,
    brandName: brand.brandType === 'PERSONAL' ? 'Jawad Iqbal' : brand.name,
    authorSubtitle: brand.description,
    brandType: brand.brandType,
  });

  const created = await prisma.$transaction(async (tx) => {
    const content = await tx.content.create({
      data: {
        brandId: brand.id,
        socialAccountId: targetAccountId,
        targetPlatform,
        title: graphic.title,
        hook: graphic.hook,
        body: graphic.body,
        hashtags: graphic.hashtags,
        contentPillar: graphic.contentPillar,
        contentType: 'IMAGE',
        language,
        status: 'DRAFT',
        aiGenerated: true,
        aiModel: model,
        aiReasoning: graphic.reasoning,
        contentHash: computeContentHash(graphic.body),
      },
    });

    const asset = await tx.mediaAsset.create({
      data: {
        contentId: content.id,
        assetType: 'GRAPHIC_CARD_PNG',
        title: graphic.card.headline,
        fileName: slugifyFileName(graphic.card.headline, 'png'),
        mimeType: 'image/png',
        sizeBytes: pngBuffer.length,
        slideData: graphic.card,
        binaryData: pngBuffer,
      },
    });

    return { content, asset };
  });

  await recordActivity(
    {
      userId,
      action: 'AI_GRAPHIC_CARD_GENERATED',
      entityType: 'Content',
      entityId: created.content.id,
      metadata: { brandId: brand.id, sizeBytes: pngBuffer.length },
    },
    prisma
  );

  return {
    item: {
      ...sanitizeContentForClient(created.content),
      mediaAsset: sanitizeAssetMetadata(created.asset),
    },
  };
}

/**
 * Generate a 1080x1920 vertical 9:16 Instagram Story (Poll / Behind-the-Scenes / Quick Tip) + PNG asset.
 */
export async function generateInstagramStoryPost(
  userId,
  { brandId, pillar, topic, storyType = 'QUICK_TIP', language = 'EN', socialAccountId },
  deps = {}
) {
  const prisma = deps.prisma || getPrisma();
  const brand = await getBrandById(userId, brandId, prisma);
  let targetAccountId = brand.defaultAccountId;
  if (socialAccountId) {
    const acc = await prisma.socialAccount.findFirst({ where: { id: socialAccountId, userId } });
    if (acc) targetAccountId = acc.id;
  }

  const { story, model } = await generateBrandStory(
    { brand, pillar, topic, storyType, language },
    deps
  );

  const pngBuffer = renderStoryCardPngBuffer({
    story,
    brandName: brand.brandType === 'PERSONAL' ? 'Jawad Iqbal' : brand.name,
    authorSubtitle: brand.description,
    brandType: brand.brandType,
  });

  const created = await prisma.$transaction(async (tx) => {
    const content = await tx.content.create({
      data: {
        brandId: brand.id,
        socialAccountId: targetAccountId,
        targetPlatform: 'INSTAGRAM',
        title: story.title,
        hook: story.headline,
        body: story.body,
        hashtags: story.hashtags,
        contentPillar: story.contentPillar,
        contentType: 'STORY',
        language,
        status: 'DRAFT',
        aiGenerated: true,
        aiModel: model,
        aiReasoning: story.reasoning,
        contentHash: computeContentHash(`${story.headline} ${story.body}`),
      },
    });

    const asset = await tx.mediaAsset.create({
      data: {
        contentId: content.id,
        assetType: 'GRAPHIC_CARD_PNG',
        title: story.headline,
        fileName: slugifyFileName(story.headline, 'png'),
        mimeType: 'image/png',
        sizeBytes: pngBuffer.length,
        slideData: story,
        binaryData: pngBuffer,
      },
    });

    return { content, asset };
  });

  await recordActivity(
    {
      userId,
      action: 'AI_STORY_GENERATED',
      entityType: 'Content',
      entityId: created.content.id,
      metadata: { brandId: brand.id, storyType: story.storyType, sizeBytes: pngBuffer.length },
    },
    prisma
  );

  return {
    item: {
      ...sanitizeContentForClient(created.content),
      mediaAsset: sanitizeAssetMetadata(created.asset),
    },
  };
}

/**
 * Create a 1080x1920 vertical 9:16 Instagram Promo Story card derived directly from a
 * YouTube video (typically 16:9 Long-Form) with zero extra AI token cost.
 */
export async function generateInstagramPromoStoryFromVideo(
  userId,
  { videoContentId, socialAccountId },
  deps = {}
) {
  const prisma = deps.prisma || getPrisma();
  const videoContent = await prisma.content.findFirst({
    where: { id: videoContentId, brand: { userId } },
    include: { brand: true, mediaAsset: true },
  });

  if (!videoContent) {
    throw new NotFoundError('Source video content not found', 'CONTENT_NOT_FOUND');
  }

  let targetAccountId = socialAccountId || null;
  if (targetAccountId && prisma.socialAccount?.findFirst) {
    const acc = await prisma.socialAccount.findFirst({
      where: { id: targetAccountId, userId, platform: 'INSTAGRAM' },
    });
    if (!acc) targetAccountId = null;
  }
  if (!targetAccountId && prisma.socialAccount?.findMany) {
    const igAccs = await prisma.socialAccount.findMany({
      where: { userId, platform: 'INSTAGRAM', connectionStatus: 'CONNECTED' },
      orderBy: { createdAt: 'asc' },
    });
    targetAccountId = igAccs[0]?.id || null;
  }

  const brand = videoContent.brand;
  const videoSlide =
    videoContent.mediaAsset?.slideData && typeof videoContent.mediaAsset.slideData === 'object'
      ? videoContent.mediaAsset.slideData
      : {};
  const scenes = Array.isArray(videoSlide.scenes) ? videoSlide.scenes : [];
  const takeawayBullets = scenes
    .slice(0, 2)
    .map((s) => (s?.headline || s?.keyPoint || '').trim())
    .filter(Boolean);

  const youtubeUrl = videoContent.externalPostUrl || null;
  const headline = String(videoSlide.videoTitle || videoContent.title || 'New YouTube Deep Dive').slice(
    0,
    65
  );
  const firstBodySentence = String(
    videoContent.hook || videoSlide.subtitle || videoContent.body || ''
  )
    .replace(/https?:\/\/\S+/gi, '')
    .trim()
    .slice(0, 175);

  const story = {
    title: `IG Promo Story: ${headline}`.slice(0, 120),
    storyType: 'YOUTUBE_PROMO',
    eyebrow: videoSlide.aspectRatio === '16:9' ? 'FULL YOUTUBE DEEP DIVE' : 'NEW ON YOUTUBE',
    headline,
    highlightPhrase: String(videoSlide.highlightPhrase || '').trim() || headline.split(' ').slice(-2).join(' '),
    body: firstBodySentence || 'Full engineering breakdown now live on YouTube.',
    pollOptions:
      takeawayBullets.length >= 2
        ? takeawayBullets
        : [
            takeawayBullets[0] || 'Architecture walkthrough & code trade-offs',
            youtubeUrl ? 'Full breakdown live — link in bio / YouTube' : 'Watch full episode on YouTube channel',
          ],
    ctaPill: 'WATCH FULL VIDEO ON YOUTUBE',
    contentPillar: videoContent.contentPillar || 'YouTube Deep Dive',
    hashtags: Array.isArray(videoContent.hashtags) ? videoContent.hashtags.slice(0, 5) : [],
    reasoning: `Cross-platform Instagram Story promotion for YouTube video ${videoContent.id}`,
    promotedContentId: videoContent.id,
    youtubeUrl,
  };

  const pngBuffer = renderStoryCardPngBuffer({
    story,
    brandName: brand.brandType === 'PERSONAL' ? 'Jawad Iqbal' : brand.name,
    authorSubtitle: brand.description,
    brandType: brand.brandType,
  });

  const promoCaption = [
    `New YouTube Deep Dive: ${headline}`,
    firstBodySentence,
    youtubeUrl ? `Watch full video: ${youtubeUrl}` : 'Watch the full episode on my YouTube channel (link in bio).',
  ]
    .filter(Boolean)
    .join('\n\n');

  const created = await prisma.$transaction(async (tx) => {
    const content = await tx.content.create({
      data: {
        brandId: brand.id,
        socialAccountId: targetAccountId,
        targetPlatform: 'INSTAGRAM',
        title: story.title,
        hook: story.headline,
        body: promoCaption,
        hashtags: story.hashtags,
        contentPillar: story.contentPillar,
        contentType: 'STORY',
        language: videoContent.language || 'EN',
        status: 'DRAFT',
        aiGenerated: true,
        aiModel: 'cross-promo-story-builder',
        aiReasoning: story.reasoning,
        contentHash: computeContentHash(`${story.headline} ${videoContent.id}`),
      },
    });

    const asset = await tx.mediaAsset.create({
      data: {
        contentId: content.id,
        assetType: 'GRAPHIC_CARD_PNG',
        title: story.headline,
        fileName: slugifyFileName(`yt-promo-${story.headline}`, 'png'),
        mimeType: 'image/png',
        sizeBytes: pngBuffer.length,
        slideData: story,
        binaryData: pngBuffer,
      },
    });

    return { content, asset };
  });

  await recordActivity(
    {
      userId,
      action: 'YOUTUBE_PROMO_STORY_CREATED',
      entityType: 'Content',
      entityId: created.content.id,
      metadata: {
        promotedContentId: videoContent.id,
        brandId: brand.id,
        sizeBytes: pngBuffer.length,
      },
    },
    prisma
  );

  return {
    item: {
      ...sanitizeContentForClient(created.content),
      mediaAsset: sanitizeAssetMetadata(created.asset),
    },
  };
}

/**
 * Generate a 100% free vertical 9:16 AI Short Video / Reel (script + voiceover + H.264/AAC MP4)
 * and persist Content (VIDEO) + MediaAsset (SHORT_VIDEO_MP4).
 * When `async: true`, returns immediately (HTTP 202) after creating storyboard + placeholder asset
 * and finishes FFmpeg/TTS rendering in the background to prevent reverse-proxy timeouts.
 */
export async function suggestKaagazTopicIdeas(
  userId,
  { brandId, country = 'Pakistan', kaagazLang = 'Roman Urdu' } = {},
  deps = {}
) {
  const prisma = deps.prisma || getPrisma();
  const brand = brandId ? await getBrandById(userId, brandId, prisma) : null;
  return generateKaagazTopicIdeas({ country, kaagazLang, brand }, deps);
}

const KAAGAZ_ALLOWED_PLATFORMS = new Set(['FACEBOOK', 'INSTAGRAM', 'YOUTUBE']);

export async function generateShortVideoPost(
  userId,
  {
    brandId,
    pillar,
    topic,
    targetDurationSec = 45,
    aspectRatio = '9:16',
    sceneCount,
    language = 'EN',
    socialAccountId,
    socialAccountIds,
    enableTts = true,
    renderEngine = 'STORY_EXPLAINER',
    kaagazConfig = null,
    async: isAsync = false,
  },
  deps = {}
) {
  if (renderEngine === 'AUTO_AGENTIC') {
    const { startAgenticGeneration } = await import('../agent-pipeline/agentPipeline.service.js');
    return startAgenticGeneration(
      userId,
      {
        format: 'VIDEO',
        brandId,
        pillar,
        topic,
        targetDurationSec,
        aspectRatio,
        sceneCount,
        language,
        socialAccountId,
        enableTts,
        async: isAsync,
      },
      deps
    );
  }
  const prisma = deps.prisma || getPrisma();
  const brand = await getBrandById(userId, brandId, prisma);
  let targetAccountId = brand.defaultAccountId;
  let targetPlatform = 'LINKEDIN';

  const requestedIds = Array.isArray(socialAccountIds)
    ? socialAccountIds.filter(Boolean)
    : socialAccountId
      ? [socialAccountId]
      : [];

  if (requestedIds.length > 0) {
    const chosenAccounts = prisma.socialAccount?.findMany
      ? await prisma.socialAccount.findMany({ where: { id: { in: requestedIds }, userId } })
      : [await prisma.socialAccount.findFirst({ where: { id: requestedIds[0], userId } })].filter(Boolean);

    if (renderEngine === 'KAAGAZ_3D') {
      const invalid = chosenAccounts.find((a) => !KAAGAZ_ALLOWED_PLATFORMS.has(a.platform));
      if (invalid) {
        throw new BadRequestError(
          `Kaagaz 3D Video Studio Kit is restricted to your Facebook Page, Instagram, and YouTube accounts (cannot target ${invalid.platform}).`,
          'KAAGAZ_PLATFORM_RESTRICTED'
        );
      }
    }
    const primaryAcc = chosenAccounts[0];
    if (primaryAcc) {
      targetAccountId = primaryAcc.id;
      targetPlatform = primaryAcc.platform;
    }
  } else if (renderEngine === 'KAAGAZ_3D' && prisma.socialAccount?.findMany) {
    // Auto-select Video-Kit-tagged new FB/IG/YT account rather than defaulting to LinkedIn
    const fbIgYt = await prisma.socialAccount.findMany({
      where: {
        userId,
        platform: { in: ['FACEBOOK', 'INSTAGRAM', 'YOUTUBE'] },
        connectionStatus: 'CONNECTED',
      },
      orderBy: { createdAt: 'desc' },
    });
    const tagged = fbIgYt.find((a) => a.scheduleConfig?.videoKitEnabled === true) || fbIgYt[0];
    if (tagged) {
      targetAccountId = tagged.id;
      targetPlatform = tagged.platform;
    } else {
      targetAccountId = null;
      targetPlatform = 'YOUTUBE';
    }
  }

  const normalizedAspectRatio = aspectRatio === '16:9' ? '16:9' : '9:16';

  if (renderEngine === 'KAAGAZ_3D') {
    const kCfg = {
      country: kaagazConfig?.country || 'Pakistan',
      kaagazLang: kaagazConfig?.kaagazLang || (language === 'EN' ? 'English' : 'Roman Urdu'),
      voiceMode: kaagazConfig?.voiceMode || 'MULTI',
    };
    const { video, model } = await generateKaagazStorySpec(
      {
        brand,
        topic,
        country: kCfg.country,
        kaagazLang: kCfg.kaagazLang,
        targetDurationSec,
        aspectRatio: normalizedAspectRatio,
        language,
      },
      deps
    );

    const kSlideData = {
      eyebrow: video.eyebrow,
      videoTitle: video.videoTitle,
      highlightPhrase: '',
      subtitle: video.subtitle,
      kaagazStory: video.kaagazStory,
      kaagazConfig: kCfg,
      thumbnailSpec: video.thumbnailSpec,
      enableTts,
      preferredEngine: 'KAAGAZ_3D',
      aspectRatio: normalizedAspectRatio,
      targetDurationSec,
      estimatedDurationSec: targetDurationSec,
      sceneCount: video.kaagazStory?.lines?.length || 12,
    };

    const created = await prisma.$transaction(async (tx) => {
      const content = await tx.content.create({
        data: {
          brandId: brand.id,
          socialAccountId: targetAccountId,
          targetPlatform,
          title: video.title,
          hook: video.hook,
          body: video.body,
          hashtags: video.hashtags,
          contentPillar: video.contentPillar,
          contentType: 'VIDEO',
          language,
          status: 'DRAFT',
          aiGenerated: true,
          aiModel: model,
          aiReasoning: video.reasoning,
          contentHash: computeContentHash(video.body),
        },
      });
      const asset = await tx.mediaAsset.create({
        data: {
          contentId: content.id,
          assetType: 'SHORT_VIDEO_MP4',
          title: video.videoTitle,
          fileName: slugifyFileName(video.videoTitle, 'mp4'),
          mimeType: 'video/mp4',
          sizeBytes: 0,
          slideData: {
            ...kSlideData,
            renderStatus: 'RENDERING',
            renderEngine: 'KAAGAZ_3D_GH_ACTIONS',
          },
          binaryData: Buffer.alloc(0),
        },
      });
      return { content, asset };
    });

    const env = getEnv();
    const githubToken =
      deps.githubToken !== undefined
        ? deps.githubToken
        : env.GITHUB_ACTIONS_TOKEN || env.PORTFOLIO_GITHUB_TOKEN;

    if (githubToken && !deps.execFileAsync) {
      await dispatchRemotionGithubWorkflow(
        { contentId: created.content.id },
        { ...deps, githubToken, env }
      );
    }

    return {
      rendering: true,
      renderEngine: 'KAAGAZ_3D_GH_ACTIONS',
      item: {
        ...sanitizeContentForClient(created.content),
        mediaAsset: sanitizeAssetMetadata(created.asset),
      },
    };
  }

  const { video, model } = await generateBrandVideoScript(
    {
      brand,
      pillar,
      topic,
      sceneCount,
      targetDurationSec,
      aspectRatio: normalizedAspectRatio,
      language,
      renderEngine,
    },
    deps
  );

  const brandDisplayName = brand.brandType === 'PERSONAL' ? 'Jawad Iqbal' : brand.name;
  const maxMiddleScenes = sceneCount ? (sceneCount >= 3 ? sceneCount - 2 : 1) : 20;
  const normalizedScenes = (video.scenes || []).slice(0, maxMiddleScenes);
  const exactTotalScenes =
    sceneCount === 2 ? 1 + normalizedScenes.length : normalizedScenes.length + 2;
  const scopedVideo = {
    ...video,
    scenes: normalizedScenes,
    targetSceneCount: sceneCount ? exactTotalScenes : undefined,
    targetDurationSec,
    aspectRatio: normalizedAspectRatio,
  };
  const normalizedPreferredEngine =
    renderEngine === 'STORY_EXPLAINER'
      ? 'STORY_EXPLAINER'
      : renderEngine === 'CARTOON_3D'
        ? 'CARTOON_3D'
        : renderEngine === 'BANG_MOTION'
          ? 'BANG_MOTION'
          : 'REMOTION';

  const slideDataBase = {
    eyebrow: video.eyebrow,
    videoTitle: video.videoTitle,
    highlightPhrase: video.highlightPhrase,
    subtitle: video.subtitle,
    hookVoiceover: video.hookVoiceover,
    scenes: normalizedScenes,
    outroCta: video.outroCta,
    outroVoiceover: video.outroVoiceover,
    engagementQuestion: video.engagementQuestion,
    vsTopLabel: video.vsTopLabel,
    vsTopPros: video.vsTopPros,
    vsTopFailStamp: video.vsTopFailStamp,
    vsBottomLabel: video.vsBottomLabel,
    vsBottomConStamp: video.vsBottomConStamp,
    proofUrl: video.proofUrl,
    proofExcerpt: video.proofExcerpt,
    proofHighlight: video.proofHighlight,
    enableTts,
    preferredEngine: normalizedPreferredEngine,
    aspectRatio: normalizedAspectRatio,
    targetDurationSec,
    estimatedDurationSec: targetDurationSec,
    ...(sceneCount ? { targetSceneCount: exactTotalScenes } : {}),
    sceneCount: exactTotalScenes,
  };

  if (isAsync) {
    const created = await prisma.$transaction(async (tx) => {
      const content = await tx.content.create({
        data: {
          brandId: brand.id,
          socialAccountId: targetAccountId,
          targetPlatform,
          title: video.title,
          hook: video.hook,
          body: video.body,
          hashtags: video.hashtags,
          contentPillar: video.contentPillar,
          contentType: 'VIDEO',
          language,
          status: 'DRAFT',
          aiGenerated: true,
          aiModel: model,
          aiReasoning: video.reasoning,
          contentHash: computeContentHash(video.body),
        },
      });

      const asset = await tx.mediaAsset.create({
        data: {
          contentId: content.id,
          assetType: 'SHORT_VIDEO_MP4',
          title: video.videoTitle,
          fileName: slugifyFileName(video.videoTitle, 'mp4'),
          mimeType: 'video/mp4',
          sizeBytes: 0,
          slideData: {
            ...slideDataBase,
            renderStatus: 'RENDERING',
          },
          binaryData: Buffer.alloc(0),
        },
      });

      return { content, asset };
    });

    const env = getEnv();
    const githubToken =
      deps.githubToken !== undefined
        ? deps.githubToken
        : env.GITHUB_ACTIONS_TOKEN || env.PORTFOLIO_GITHUB_TOKEN;

    if (githubToken && !deps.execFileAsync && deps.preferRemotion !== false) {
      const dispatchResult = await dispatchRemotionGithubWorkflow(
        { contentId: created.content.id },
        { ...deps, githubToken, env }
      );
      if (dispatchResult.dispatched) {
        const callbackEngine =
          slideDataBase.preferredEngine === 'STORY_EXPLAINER'
            ? 'STORY_EXPLAINER_GH_ACTIONS'
            : slideDataBase.preferredEngine === 'CARTOON_3D'
              ? 'CARTOON_3D_GH_ACTIONS'
              : slideDataBase.preferredEngine === 'BANG_MOTION'
                ? 'BANG_MOTION_GH_ACTIONS'
                : 'REMOTION_GH_ACTIONS';
        const updatedAsset = await prisma.mediaAsset.update({
          where: { id: created.asset.id },
          data: {
            slideData: {
              ...slideDataBase,
              renderStatus: 'RENDERING',
              renderEngine: callbackEngine,
            },
          },
        });
        return {
          rendering: true,
          renderEngine: callbackEngine,
          item: {
            ...sanitizeContentForClient(created.content),
            mediaAsset: sanitizeAssetMetadata(updatedAsset),
          },
        };
      }
      logger.warn('GitHub Remotion dispatch fell back to local renderer', {
        contentId: created.content.id,
        reason: dispatchResult.reason,
      });
    }

    const backgroundRenderPromise = (async () => {
      try {
        const rendered = await renderShortVideoMp4Buffer(
          {
            videoScript: scopedVideo,
            brandName: brandDisplayName,
            authorSubtitle: brand.description,
            brandType: brand.brandType,
            language,
            enableTts,
          },
          deps
        );

        await prisma.mediaAsset.update({
          where: { id: created.asset.id },
          data: {
            binaryData: rendered.buffer,
            sizeBytes: rendered.buffer.length,
            slideData: {
              ...slideDataBase,
              sceneCount: rendered.sceneCount,
              estimatedDurationSec: rendered.estimatedDurationSec,
              renderStatus: 'READY',
              renderEngine: 'FFMPEG_LOCAL',
            },
          },
        });

        await recordActivity(
          {
            userId,
            action: 'AI_VIDEO_GENERATED',
            entityType: 'Content',
            entityId: created.content.id,
            metadata: {
              brandId: brand.id,
              sceneCount: rendered.sceneCount,
              sizeBytes: rendered.buffer.length,
              renderEngine: 'FFMPEG_LOCAL',
              async: true,
            },
          },
          prisma
        );
      } catch (err) {
        logger.error('Async video render failed', {
          contentId: created.content.id,
          error: err.message,
        });
        await prisma.mediaAsset
          .update({
            where: { id: created.asset.id },
            data: {
              slideData: {
                ...slideDataBase,
                renderStatus: 'FAILED',
                renderError: err.message || 'Video rendering failed',
              },
            },
          })
          .catch(() => {});
      }
    })();

    return {
      rendering: true,
      renderEngine: 'FFMPEG_LOCAL',
      renderPromise: deps.returnRenderPromise ? backgroundRenderPromise : undefined,
      item: {
        ...sanitizeContentForClient(created.content),
        mediaAsset: sanitizeAssetMetadata(created.asset),
      },
    };
  }

  const rendered = await renderShortVideoMp4Buffer(
    {
      videoScript: scopedVideo,
      brandName: brandDisplayName,
      authorSubtitle: brand.description,
      brandType: brand.brandType,
      language,
      enableTts,
    },
    deps
  );

  const mp4Buffer = rendered.buffer;

  const created = await prisma.$transaction(async (tx) => {
    const content = await tx.content.create({
      data: {
        brandId: brand.id,
        socialAccountId: targetAccountId,
        targetPlatform,
        title: video.title,
        hook: video.hook,
        body: video.body,
        hashtags: video.hashtags,
        contentPillar: video.contentPillar,
        contentType: 'VIDEO',
        language,
        status: 'DRAFT',
        aiGenerated: true,
        aiModel: model,
        aiReasoning: video.reasoning,
        contentHash: computeContentHash(video.body),
      },
    });

    const asset = await tx.mediaAsset.create({
      data: {
        contentId: content.id,
        assetType: 'SHORT_VIDEO_MP4',
        title: video.videoTitle,
        fileName: slugifyFileName(video.videoTitle, 'mp4'),
        mimeType: 'video/mp4',
        sizeBytes: mp4Buffer.length,
        slideData: {
          ...slideDataBase,
          sceneCount: rendered.sceneCount,
          estimatedDurationSec: rendered.estimatedDurationSec,
          renderStatus: 'READY',
        },
        binaryData: mp4Buffer,
      },
    });

    return { content, asset };
  });

  await recordActivity(
    {
      userId,
      action: 'AI_VIDEO_GENERATED',
      entityType: 'Content',
      entityId: created.content.id,
      metadata: {
        brandId: brand.id,
        sceneCount: rendered.sceneCount,
        sizeBytes: mp4Buffer.length,
      },
    },
    prisma
  );

  return {
    rendering: false,
    item: {
      ...sanitizeContentForClient(created.content),
      mediaAsset: sanitizeAssetMetadata(created.asset),
    },
  };
}

/**
 * Attach a user-uploaded PNG/JPEG/WebP image (data URL or base64) to an existing or new Content draft.
 */
export async function attachUploadedImageToContent(
  userId,
  { contentId, dataUrl, fileName = 'upload.png', title = 'Attached Image' },
  prisma = getPrisma()
) {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || '');
  if (!match) {
    throw new BadRequestError(
      'Image must be a valid base64 data URL (PNG, JPEG, or WebP)',
      'INVALID_IMAGE_DATA'
    );
  }

  const mimeType = match[1];
  if (!ALLOWED_IMAGE_MIME.has(mimeType)) {
    throw new BadRequestError('Unsupported image format', 'UNSUPPORTED_MIME');
  }

  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    throw new BadRequestError('Image must be non-empty and <= 2.5 MB', 'IMAGE_TOO_LARGE');
  }

  const content = await prisma.content.findFirst({
    where: { id: contentId, brand: { userId } },
  });
  if (!content) {
    throw new NotFoundError('Content item not found', 'CONTENT_NOT_FOUND');
  }

  const ext = mimeType === 'image/jpeg' ? 'jpg' : mimeType.split('/')[1];
  const safeName = slugifyFileName(fileName.replace(/\.[^.]+$/, ''), ext);

  const asset = await prisma.$transaction(async (tx) => {
    await tx.content.update({
      where: { id: content.id },
      data: { contentType: 'IMAGE' },
    });

    return tx.mediaAsset.upsert({
      where: { contentId: content.id },
      update: {
        assetType: 'UPLOADED_IMAGE',
        title,
        fileName: safeName,
        mimeType,
        sizeBytes: buffer.length,
        slideData: null,
        binaryData: buffer,
        externalUrn: null,
      },
      create: {
        contentId: content.id,
        assetType: 'UPLOADED_IMAGE',
        title,
        fileName: safeName,
        mimeType,
        sizeBytes: buffer.length,
        binaryData: buffer,
      },
    });
  });

  await recordActivity(
    {
      userId,
      action: 'MEDIA_IMAGE_ATTACHED',
      entityType: 'Content',
      entityId: content.id,
      metadata: { mimeType, sizeBytes: buffer.length },
    },
    prisma
  );

  return sanitizeAssetMetadata(asset);
}

/**
 * Retrieve raw binary data + metadata for previewing or downloading an attached MediaAsset.
 */
export async function getMediaAssetFile(userId, contentId, prisma = getPrisma()) {
  const asset = await prisma.mediaAsset.findFirst({
    where: {
      contentId,
      content: { brand: { userId } },
    },
  });

  if (!asset) {
    throw new NotFoundError('No media asset attached to this content', 'MEDIA_NOT_FOUND');
  }

  if (asset.slideData?.generating || (asset.sizeBytes === 0 && asset.assetType !== 'SHORT_VIDEO_MP4')) {
    throw new AppError('Asset is still generating via Agent Pipeline. Please wait a few seconds.', 409, 'ASSET_STILL_GENERATING');
  }
  if (asset.slideData?.renderStatus === 'CLEANED') {
    throw new NotFoundError(
      'Video MP4 binary was automatically cleaned after 7 days to free cloud storage.',
      'VIDEO_BINARY_CLEANED'
    );
  }
  if (asset.slideData?.renderStatus === 'FAILED') {
    throw new AppError(
      asset.slideData.renderError || 'Video rendering failed. Please regenerate.',
      422,
      'VIDEO_RENDER_FAILED'
    );
  }
  if (asset.slideData?.renderStatus === 'RENDERING' || (asset.sizeBytes === 0 && asset.assetType === 'SHORT_VIDEO_MP4')) {
    throw new AppError('Video is still rendering. Please wait a few seconds.', 409, 'VIDEO_STILL_RENDERING');
  }

  return asset;
}

/**
 * Retrieve a single carousel slide (or image) rendered as PNG for authenticated dashboard preview.
 */
export async function getAuthenticatedMediaSlidePng(
  userId,
  contentId,
  slideIndex = 0,
  prisma = getPrisma()
) {
  const asset = await prisma.mediaAsset.findFirst({
    where: {
      contentId,
      content: { brand: { userId } },
    },
    include: {
      content: { include: { brand: true } },
    },
  });

  if (!asset) {
    throw new NotFoundError('No media asset attached to this content', 'MEDIA_NOT_FOUND');
  }

  if (asset.assetType === 'CAROUSEL_PDF' && asset.slideData?.slides) {
    const maxIndex = asset.slideData.slides.length;
    const idx = Math.max(0, Math.min(Number(slideIndex) || 0, maxIndex));
    const pngBuffer = renderCarouselSlidePngBuffer({
      slideData: asset.slideData,
      slideIndex: idx,
      brandName:
        asset.content.brand.brandType === 'PERSONAL' ? 'Jawad Iqbal' : asset.content.brand.name,
      authorSubtitle: asset.content.brand.description,
      brandType: asset.content.brand.brandType,
    });
    return {
      mimeType: 'image/png',
      buffer: pngBuffer,
      fileName: `slide-${idx + 1}.png`,
    };
  }

  if (asset.assetType === 'GRAPHIC_CARD_PNG' || asset.assetType === 'UPLOADED_IMAGE') {
    return {
      mimeType: asset.mimeType,
      buffer: Buffer.from(asset.binaryData),
      fileName: asset.fileName,
    };
  }

  throw new BadRequestError('Slide preview is only available for carousels and image posts', 'UNSUPPORTED_SLIDE_PREVIEW');
}

/**
 * Derive smart fallback thumbnail spec from existing video/carousel metadata if AI thumbnailSpec is missing,
 * then render a 1080x1350 (or 1280x720 for 16:9) high-CTR clickbait PNG.
 */
export function buildThumbnailSpecFromContent(content, slideData = {}) {
  if (slideData?.thumbnailSpec?.topLine) {
    return slideData.thumbnailSpec;
  }
  const rawTitle = String(slideData?.videoTitle || slideData?.carouselTitle || content?.title || 'SYSTEM ALERT!')
    .toUpperCase()
    .trim();
  const words = rawTitle.split(/\s+/).filter(Boolean);
  const cut = Math.max(1, Math.ceil(words.length / 2));
  return {
    stylePreset: slideData?.aspectRatio === '16:9' ? 'YELLOW_GRID_SHOCK' : 'PLUM_DEBATE_HOOK',
    topLine: words.slice(0, cut).join(' ').slice(0, 22) || 'REAL TALK',
    accentLine: words.slice(cut).join(' ').slice(0, 22) || 'WHAT FAILED?',
    bottomBanner: String(
      slideData?.engagementQuestion || slideData?.subtitle || 'HOW DO YOU FIX THIS?'
    ).slice(0, 38),
    leftStamp: 'FAILED!',
    rightStamp: 'FIXED!',
    phoneTitle: 'LIVE APP',
    phoneHeadline: '10x Load',
    phoneAlert: 'Timeout error',
  };
}

/**
 * Render and return clickbait PNG thumbnail for a Video or Carousel Content item.
 */
export async function getMediaThumbnailPng(userId, contentId, prisma = getPrisma()) {
  const asset = await prisma.mediaAsset.findFirst({
    where: {
      contentId,
      content: { brand: { userId } },
    },
    include: {
      content: { include: { brand: true } },
    },
  });

  if (!asset) {
    throw new NotFoundError('No media asset attached to this content', 'MEDIA_NOT_FOUND');
  }

  const slideData = asset.slideData && typeof asset.slideData === 'object' ? asset.slideData : {};
  const spec = buildThumbnailSpecFromContent(asset.content, slideData);
  const customSvg =
    slideData?.agentIllustrations?.[0]?.svgMarkup || slideData?.diagramSvg || slideData?.customSvg || '';
  const pngBuffer = renderClickbaitThumbnailPngBuffer({
    thumbnailSpec: spec,
    brandName:
      asset.content.brand.brandType === 'PERSONAL' ? 'Jawad Iqbal' : asset.content.brand.name,
    brandType: asset.content.brand.brandType,
    aspectRatio: slideData.aspectRatio || '9:16',
    customSvg,
  });

  return {
    buffer: pngBuffer,
    mimeType: 'image/png',
    fileName: slugifyFileName(`${asset.title || 'cover'}-thumbnail`, 'png'),
  };
}

/**
 * Serve an HMAC-signed PNG slide or image publicly for Instagram Graph API fetching.
 */
export async function getSignedPublicMediaFile(
  { contentId, slideIndex = 0, exp, sig },
  prisma = getPrisma()
) {
  if (!verifySignedMediaParams({ contentId, slideIndex, exp, sig })) {
    throw new UnauthorizedError('Invalid or expired media signature', 'INVALID_MEDIA_SIGNATURE');
  }

  const asset = await prisma.mediaAsset.findFirst({
    where: { contentId },
    include: {
      content: {
        include: { brand: true },
      },
    },
  });

  if (!asset) {
    throw new NotFoundError('Media asset not found', 'MEDIA_NOT_FOUND');
  }

  if (String(slideIndex).toLowerCase() === 'thumbnail') {
    const slideData = asset.slideData && typeof asset.slideData === 'object' ? asset.slideData : {};
    const spec = buildThumbnailSpecFromContent(asset.content, slideData);
    const customSvg =
      slideData?.agentIllustrations?.[0]?.svgMarkup || slideData?.diagramSvg || slideData?.customSvg || '';
    const pngBuffer = renderClickbaitThumbnailPngBuffer({
      thumbnailSpec: spec,
      brandName:
        asset.content.brand.brandType === 'PERSONAL' ? 'Jawad Iqbal' : asset.content.brand.name,
      brandType: asset.content.brand.brandType,
      aspectRatio: slideData.aspectRatio || '9:16',
      customSvg,
    });
    const jpegBuffer = await encodePngBufferToJpegBuffer(pngBuffer);
    const isJpeg = jpegBuffer[0] === 0xff && jpegBuffer[1] === 0xd8;
    return {
      mimeType: isJpeg ? 'image/jpeg' : 'image/png',
      buffer: jpegBuffer,
      fileName: slugifyFileName(`${asset.title || 'reel'}-cover`, isJpeg ? 'jpg' : 'png'),
    };
  }

  if (asset.assetType === 'SHORT_VIDEO_MP4' && asset.slideData?.renderStatus === 'CLEANED') {
    throw new NotFoundError(
      'Video MP4 binary was cleaned after 7 days to free cloud storage.',
      'VIDEO_BINARY_CLEANED'
    );
  }

  if (
    asset.assetType === 'SHORT_VIDEO_MP4' &&
    (asset.slideData?.renderStatus === 'RENDERING' || !asset.binaryData || asset.binaryData.length === 0)
  ) {
    throw new AppError('Video is still rendering and not ready for ingestion yet', 409, 'VIDEO_STILL_RENDERING');
  }

  if (asset.assetType === 'CAROUSEL_PDF' && asset.slideData?.slides) {
    const idx = Number(slideIndex) || 0;
    const pngBuffer = renderCarouselSlidePngBuffer({
      slideData: asset.slideData,
      slideIndex: idx,
      brandName: asset.content.brand.brandType === 'PERSONAL' ? 'Jawad Iqbal' : asset.content.brand.name,
      authorSubtitle: asset.content.brand.description,
      brandType: asset.content.brand.brandType,
    });
    return { mimeType: 'image/png', buffer: pngBuffer, fileName: `slide-${idx + 1}.png` };
  }

  return {
    mimeType: asset.mimeType,
    buffer: Buffer.from(asset.binaryData),
    fileName: asset.fileName,
  };
}

/**
 * Trigger the GitHub Actions Remotion workflow via workflow_dispatch (7 GB RAM free Linux runner).
 */
export async function dispatchRemotionGithubWorkflow({ contentId }, deps = {}) {
  const env = deps.env || getEnv();
  const token = deps.githubToken || env.GITHUB_ACTIONS_TOKEN || env.PORTFOLIO_GITHUB_TOKEN;
  const repo = env.GITHUB_ACTIONS_REPO || 'jawad-stack/social-media-automation';
  const ref = env.GITHUB_ACTIONS_REF || 'main';
  const fetchFn = deps.fetchImpl || fetch;

  if (!token) {
    return { dispatched: false, reason: 'missing_github_token' };
  }

  try {
    const response = await fetchFn(
      `https://api.github.com/repos/${repo}/actions/workflows/remotion-render.yml/dispatches`,
      {
        method: 'POST',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'postcadence-remotion-dispatcher',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ref,
          inputs: { contentId },
        }),
        signal: AbortSignal.timeout(10000),
      }
    );

    if (response.status === 204 || response.ok) {
      return { dispatched: true };
    }
    const errText = await response.text().catch(() => '');
    return {
      dispatched: false,
      reason: `github_http_${response.status}: ${errText.slice(0, 160)}`,
    };
  } catch (err) {
    return { dispatched: false, reason: err.message || 'dispatch_network_error' };
  }
}

/**
 * Return storyboard + brand props to the authenticated GitHub Actions Remotion worker.
 */
export async function getVideoJobPayload(contentId, prisma = getPrisma()) {
  const content = await prisma.content.findFirst({
    where: { id: contentId },
    include: {
      brand: true,
      mediaAsset: true,
    },
  });

  if (!content || !content.mediaAsset || content.mediaAsset.assetType !== 'SHORT_VIDEO_MP4') {
    throw new NotFoundError('Video render job not found', 'VIDEO_JOB_NOT_FOUND');
  }

  const slideData = content.mediaAsset.slideData || {};
  const brandName =
    content.brand.brandType === 'PERSONAL' ? 'Jawad Iqbal' : content.brand.name;

  // Bake crisp SVG clickbait cover directly into payload so Frame 0 on IG Reels / TikTok / LinkedIn renders it with zero extra GH deps
  const thumbnailSpec = buildThumbnailSpecFromContent(content, slideData);
  const heroCustomSvg = slideData?.agentIllustrations?.[0]?.svgMarkup || '';
  const thumbnailSvg = buildClickbaitThumbnailSvg({
    thumbnailSpec,
    brandName,
    brandType: content.brand.brandType,
    aspectRatio: slideData.aspectRatio || '9:16',
    customSvg: heroCustomSvg,
    videoFrame: true,
  });

  return {
    contentId: content.id,
    videoScript: {
      ...slideData,
      thumbnailSpec,
      thumbnailSvg,
    },
    brandName,
    brandSubtitle: content.brand.description,
    brandType: content.brand.brandType,
    aspectRatio: slideData.aspectRatio || '9:16',
    targetDurationSec: slideData.targetDurationSec || 45,
    language: content.language || 'EN',
    enableTts: slideData.enableTts !== false,
    renderEngine:
      slideData.preferredEngine === 'KAAGAZ_3D' ||
      slideData.renderEngine === 'KAAGAZ_3D_GH_ACTIONS'
        ? 'KAAGAZ_3D'
        : slideData.preferredEngine === 'STORY_EXPLAINER' ||
            slideData.renderEngine === 'STORY_EXPLAINER_GH_ACTIONS'
          ? 'STORY_EXPLAINER'
          : slideData.preferredEngine === 'CARTOON_3D' ||
              slideData.renderEngine === 'CARTOON_3D_GH_ACTIONS'
            ? 'CARTOON_3D'
            : slideData.preferredEngine === 'BANG_MOTION' ||
                slideData.renderEngine === 'BANG_MOTION_GH_ACTIONS'
              ? 'BANG_MOTION'
              : 'REMOTION',
  };
}

/**
 * Save finished Remotion MP4 binary uploaded by the authenticated GitHub Actions worker.
 */
export async function completeVideoRenderCallback(
  contentId,
  mp4Buffer,
  { durationSec, renderEngine = 'REMOTION_GH_ACTIONS' } = {},
  prisma = getPrisma()
) {
  const buf = Buffer.isBuffer(mp4Buffer) ? mp4Buffer : Buffer.from(mp4Buffer || []);
  if (buf.length < 4096) {
    throw new BadRequestError('Uploaded video payload is empty or invalid', 'INVALID_VIDEO_UPLOAD');
  }

  const asset = await prisma.mediaAsset.findFirst({
    where: { contentId },
    include: { content: { include: { brand: true } } },
  });

  if (!asset) {
    throw new NotFoundError('Media asset not found for callback', 'MEDIA_NOT_FOUND');
  }

  const prevSlideData = asset.slideData && typeof asset.slideData === 'object' ? asset.slideData : {};
  const assetMetaSelect = {
    id: true,
    contentId: true,
    assetType: true,
    mimeType: true,
    fileName: true,
    sizeBytes: true,
    slideData: true,
    createdAt: true,
    updatedAt: true,
  };
  const updated = await prisma.mediaAsset.update({
    where: { id: asset.id },
    data: {
      binaryData: buf,
      sizeBytes: buf.length,
      slideData: {
        ...prevSlideData,
        estimatedDurationSec: durationSec || prevSlideData.estimatedDurationSec || 18,
        renderStatus: 'READY',
        renderEngine,
        renderError: null,
      },
    },
    select: assetMetaSelect,
  });

  // Sync rendered MP4 binary cleanly to any cloned sibling destinations sharing this video
  if (prisma.mediaAsset.findMany) {
    const pendingSiblings = await prisma.mediaAsset.findMany({
      where: {
        id: { not: asset.id },
        assetType: 'SHORT_VIDEO_MP4',
        sizeBytes: 0,
      },
      select: { id: true, slideData: true },
    });
    for (const sibling of pendingSiblings) {
      if (sibling.slideData?.sharedFromContentId === contentId) {
        await prisma.mediaAsset.update({
          where: { id: sibling.id },
          data: {
            binaryData: Buffer.from(buf),
            sizeBytes: buf.length,
            slideData: {
              ...sibling.slideData,
              estimatedDurationSec: durationSec || sibling.slideData.estimatedDurationSec || 18,
              renderStatus: 'READY',
              renderEngine,
              renderError: null,
            },
          },
          select: { id: true },
        });
      }
    }
  }

  await recordActivity(
    {
      userId: asset.content.brand.userId,
      action: 'AI_VIDEO_GENERATED',
      entityType: 'Content',
      entityId: contentId,
      metadata: {
        brandId: asset.content.brandId,
        sizeBytes: buf.length,
        renderEngine,
      },
    },
    prisma
  );

  return sanitizeAssetMetadata(updated);
}

/**
 * Mark a background video render job as failed with a readable error message.
 */
export async function failVideoRenderCallback(contentId, errorMessage, prisma = getPrisma()) {
  const asset = await prisma.mediaAsset.findFirst({ where: { contentId } });
  if (!asset) {
    throw new NotFoundError('Media asset not found for failure callback', 'MEDIA_NOT_FOUND');
  }

  const prevSlideData = asset.slideData && typeof asset.slideData === 'object' ? asset.slideData : {};
  const cleanError = String(errorMessage || 'Remotion render failed').slice(0, 400);
  const updated = await prisma.mediaAsset.update({
    where: { id: asset.id },
    data: {
      slideData: {
        ...prevSlideData,
        renderStatus: 'FAILED',
        renderError: cleanError,
      },
    },
  });

  if (prisma.mediaAsset.findMany) {
    const pendingSiblings = await prisma.mediaAsset.findMany({
      where: {
        id: { not: asset.id },
        assetType: 'SHORT_VIDEO_MP4',
        sizeBytes: 0,
      },
      select: { id: true, slideData: true },
    });
    for (const sibling of pendingSiblings) {
      if (sibling.slideData?.sharedFromContentId === contentId) {
        await prisma.mediaAsset.update({
          where: { id: sibling.id },
          data: {
            slideData: {
              ...sibling.slideData,
              renderStatus: 'FAILED',
              renderError: cleanError,
            },
          },
        });
      }
    }
  }

  return sanitizeAssetMetadata(updated);
}

/**
 * Free Neon Postgres storage by clearing SHORT_VIDEO_MP4 binaryData for posts published > maxAgeDays ago
 * (default 7 days), while preserving captions, thumbnails, post URLs, and analytics.
 */
export async function pruneExpiredPublishedMedia(
  prisma = getPrisma(),
  { maxAgeDays = 7, userId = null, now = new Date() } = {}
) {
  if (!prisma?.mediaAsset?.findMany) {
    return { cleanedCount: 0, freedBytes: 0, cleanedContentIds: [], maxAgeDays };
  }

  const safeDays = Math.max(1, Number(maxAgeDays) || 7);
  const cutoffDate = new Date(now.getTime() - safeDays * 24 * 60 * 60 * 1000);

  const candidates = await prisma.mediaAsset.findMany({
    where: {
      assetType: 'SHORT_VIDEO_MP4',
      sizeBytes: { gt: 0 },
      content: {
        status: 'PUBLISHED',
        ...(userId ? { brand: { userId } } : {}),
        OR: [
          { publishedAt: { not: null, lte: cutoffDate } },
          { publishedAt: null, updatedAt: { lte: cutoffDate } },
        ],
      },
    },
    select: {
      id: true,
      contentId: true,
      sizeBytes: true,
      slideData: true,
    },
  });

  let cleanedCount = 0;
  let freedBytes = 0;
  const cleanedContentIds = [];
  const emptyBuf = Buffer.alloc(0);

  for (const asset of candidates) {
    const originalSizeBytes = Number(asset.sizeBytes || 0);
    const prevSlideData = asset.slideData && typeof asset.slideData === 'object' ? asset.slideData : {};
    await prisma.mediaAsset.update({
      where: { id: asset.id },
      data: {
        binaryData: emptyBuf,
        sizeBytes: 0,
        slideData: {
          ...prevSlideData,
          renderStatus: 'CLEANED',
          binaryCleanedAt: now.toISOString(),
          cleanedBytes: originalSizeBytes,
        },
      },
      select: { id: true },
    });
    cleanedCount += 1;
    freedBytes += originalSizeBytes;
    cleanedContentIds.push(asset.contentId);
  }

  return {
    cleanedCount,
    freedBytes,
    cleanedContentIds,
    maxAgeDays: safeDays,
    cutoffDate: cutoffDate.toISOString(),
  };
}
