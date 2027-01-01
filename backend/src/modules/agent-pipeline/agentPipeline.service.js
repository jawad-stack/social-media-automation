/**
 * Multi-Format Agentic Pipeline Service:
 * Handles async/sync agent execution across TEXT, GRAPHIC, CAROUSEL, and VIDEO,
 * live Postgres checkpoints (`Content.agentTrace`), asset rendering, and single-step reruns.
 */
import { getEnv } from '../../config/env.js';
import { getPrisma } from '../../config/prisma.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';
import { computeContentHash } from '../../utils/textSimilarity.js';
import { getBrandById } from '../brands/brands.service.js';
import { sanitizeContentForClient } from '../content/content.service.js';
import { recordActivity } from '../logs/logs.service.js';
import {
  renderCarouselPdfBuffer,
  renderGraphicCardPngBuffer,
} from '../media/media.renderer.js';
import { renderShortVideoMp4Buffer } from '../media/video.renderer.js';
import { runMultiFormatAgentPipeline } from './directorManager.js';
import { AGENT_PIPELINE_STEPS, buildInitialAgentTrace } from './graphRunner.js';

function sanitizeAssetMetadata(asset) {
  if (!asset) return null;
  const { binaryData: _bytes, ...meta } = asset;
  return meta;
}

function slugifyName(title, ext) {
  const base = String(title || 'postcadence-asset')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50);
  return `${base || 'postcadence-asset'}.${ext}`;
}

function mapContentTypeToFormat(contentType) {
  if (contentType === 'VIDEO') return 'VIDEO';
  if (contentType === 'CAROUSEL') return 'CAROUSEL';
  if (contentType === 'IMAGE') return 'GRAPHIC';
  return 'TEXT';
}

function mapFormatToContentType(format) {
  if (format === 'VIDEO') return 'VIDEO';
  if (format === 'CAROUSEL') return 'CAROUSEL';
  if (format === 'GRAPHIC') return 'IMAGE';
  return 'TEXT';
}

function mapFormatToAssetType(format) {
  if (format === 'VIDEO') return 'SHORT_VIDEO_MP4';
  if (format === 'CAROUSEL') return 'CAROUSEL_PDF';
  if (format === 'GRAPHIC') return 'GRAPHIC_CARD_PNG';
  return null;
}

function resolveRenderEnginesForChoice(chosenEngine = 'HYBRID_STORY') {
  const key = String(chosenEngine || 'HYBRID_STORY').trim().toUpperCase();
  if (key === 'CARTOON_3D') {
    return { preferredEngine: 'CARTOON_3D', callbackEngine: 'CARTOON_3D_GH_ACTIONS' };
  }
  if (key === 'BANG_MOTION') {
    return { preferredEngine: 'BANG_MOTION', callbackEngine: 'BANG_MOTION_GH_ACTIONS' };
  }
  if (key === 'REMOTION') {
    return { preferredEngine: 'REMOTION', callbackEngine: 'REMOTION_GH_ACTIONS' };
  }
  return { preferredEngine: 'STORY_EXPLAINER', callbackEngine: 'STORY_EXPLAINER_GH_ACTIONS' };
}

function buildFinalVideoSlideData({
  payload,
  artDirection,
  illustrations,
  thumbnailSpec,
  theme,
  language = 'EN',
  targetDurationSec,
  aspectRatio,
  sceneCount,
  enableTts,
}) {
  const maxMiddleScenes = sceneCount ? (sceneCount >= 3 ? sceneCount - 2 : 1) : 20;
  const rawScenes = Array.isArray(payload.scenes) ? payload.scenes.slice(0, maxMiddleScenes) : [];
  const directions = Array.isArray(artDirection?.sceneDirections)
    ? artDirection.sceneDirections
    : [];

  const chosenEngine = artDirection?.chosenEngine || 'HYBRID_STORY';
  const { preferredEngine } = resolveRenderEnginesForChoice(chosenEngine);

  // Map ArtDirector's layoutStyle onto storyMode cleanly so Story/Hybrid Explainer renders bespoke SVGs + Bang cards + Cartoon reactions + VS/Browser/CTA
  const normalizedScenes = rawScenes.map((sc, idx) => {
    const dir = directions[idx + 1] || {};
    const layout = String(dir.layoutStyle || sc.storyMode || '').toUpperCase();
    const mappedMode =
      layout === 'SPLIT_VS' ||
      layout === 'PROOF_BROWSER' ||
      layout === 'INTERACTIVE_CTA' ||
      layout === 'BANG_CARD' ||
      layout === 'CHARACTER_STAGE'
        ? layout
        : sc.storyMode;
    return {
      ...sc,
      storyMode: mappedMode,
    };
  });

  const exactTotalScenes =
    sceneCount === 2 ? 1 + normalizedScenes.length : normalizedScenes.length + 2;

  return {
    eyebrow: payload.eyebrow,
    videoTitle: payload.videoTitle,
    highlightPhrase: payload.highlightPhrase,
    subtitle: payload.subtitle,
    hookVoiceover: payload.hookVoiceover,
    scenes: normalizedScenes,
    outroCta: payload.outroCta,
    outroVoiceover: payload.outroVoiceover,
    engagementQuestion: payload.engagementQuestion,
    vsTopLabel: payload.vsTopLabel,
    vsTopPros: payload.vsTopPros,
    vsTopFailStamp: payload.vsTopFailStamp,
    vsBottomLabel: payload.vsBottomLabel,
    vsBottomConStamp: payload.vsBottomConStamp,
    proofUrl: payload.proofUrl,
    proofExcerpt: payload.proofExcerpt,
    proofHighlight: payload.proofHighlight,
    themeTokens: theme || null,
    agentIllustrations: Array.isArray(illustrations) ? illustrations : [],
    thumbnailSpec: thumbnailSpec || null,
    hybridMode: chosenEngine === 'HYBRID_STORY',
    chosenDirectorEngine: chosenEngine,
    language,
    enableTts,
    preferredEngine,
    aspectRatio,
    targetDurationSec,
    estimatedDurationSec: targetDurationSec,
    ...(sceneCount ? { targetSceneCount: exactTotalScenes } : {}),
    sceneCount: exactTotalScenes,
  };
}

/**
 * Persist completed agent outputs + rendered binary assets (PNG / PDF / Video callback trigger).
 */
async function persistCompletedPipelineResult({
  prisma,
  userId,
  contentId,
  assetId,
  brand,
  format,
  aspectRatio,
  targetDurationSec,
  sceneCount,
  enableTts,
  result,
  deps,
}) {
  const { trace, model, payload, theme, artDirection, illustrations, thumbnailSpec } = result;
  const brandDisplayName = brand.brandType === 'PERSONAL' ? 'Jawad Iqbal' : brand.name;

  if (format === 'TEXT') {
    const updated = await prisma.content.update({
      where: { id: contentId },
      data: {
        title: payload.title,
        hook: payload.hook,
        body: payload.body,
        hashtags: payload.hashtags,
        contentPillar: payload.contentPillar,
        aiModel: model,
        aiReasoning: payload.reasoning,
        agentTrace: trace,
        contentHash: computeContentHash(payload.body),
      },
      include: { mediaAsset: true },
    });
    return { item: { ...sanitizeContentForClient(updated), mediaAsset: null } };
  }

  if (format === 'GRAPHIC') {
    const heroSvg = illustrations?.[0]?.svgMarkup || '';
    const pngBuffer = renderGraphicCardPngBuffer({
      card: payload.card,
      brandName: brandDisplayName,
      authorSubtitle: brand.description,
      brandType: brand.brandType,
      theme,
      customSvg: heroSvg,
    });

    const slideData = {
      ...payload.card,
      theme: theme || null,
      customSvg: heroSvg,
    };

    const updated = await prisma.$transaction(async (tx) => {
      const content = await tx.content.update({
        where: { id: contentId },
        data: {
          title: payload.title,
          hook: payload.hook,
          body: payload.body,
          hashtags: payload.hashtags,
          contentPillar: payload.contentPillar,
          aiModel: model,
          aiReasoning: payload.reasoning,
          agentTrace: trace,
          contentHash: computeContentHash(payload.body),
        },
      });
      const asset = await tx.mediaAsset.update({
        where: { id: assetId },
        data: {
          title: payload.card.headline,
          fileName: slugifyName(payload.card.headline, 'png'),
          mimeType: 'image/png',
          sizeBytes: pngBuffer.length,
          slideData,
          binaryData: pngBuffer,
        },
      });
      return { content, asset };
    });

    return {
      item: {
        ...sanitizeContentForClient(updated.content),
        mediaAsset: sanitizeAssetMetadata(updated.asset),
      },
    };
  }

  if (format === 'CAROUSEL') {
    const diagramSvg = illustrations?.[0]?.svgMarkup || '';
    const pdfBuffer = await renderCarouselPdfBuffer({
      eyebrow: payload.eyebrow,
      carouselTitle: payload.carouselTitle,
      highlightPhrase: payload.highlightPhrase,
      subtitle: payload.subtitle,
      brandName: brandDisplayName,
      authorSubtitle: brand.description,
      brandType: brand.brandType,
      theme,
      slides: payload.slides,
    });

    const slideData = {
      eyebrow: payload.eyebrow,
      carouselTitle: payload.carouselTitle,
      highlightPhrase: payload.highlightPhrase,
      subtitle: payload.subtitle,
      slides: payload.slides,
      theme: theme || null,
      diagramSvg,
      thumbnailSpec: thumbnailSpec || null,
    };

    const updated = await prisma.$transaction(async (tx) => {
      const content = await tx.content.update({
        where: { id: contentId },
        data: {
          title: payload.title,
          hook: payload.hook,
          body: payload.body,
          hashtags: payload.hashtags,
          contentPillar: payload.contentPillar,
          aiModel: model,
          aiReasoning: payload.reasoning,
          agentTrace: trace,
          contentHash: computeContentHash(payload.body),
        },
      });
      const asset = await tx.mediaAsset.update({
        where: { id: assetId },
        data: {
          title: payload.carouselTitle,
          fileName: slugifyName(payload.carouselTitle, 'pdf'),
          mimeType: 'application/pdf',
          sizeBytes: pdfBuffer.length,
          slideData,
          binaryData: pdfBuffer,
        },
      });
      return { content, asset };
    });

    return {
      item: {
        ...sanitizeContentForClient(updated.content),
        mediaAsset: sanitizeAssetMetadata(updated.asset),
      },
    };
  }

  // VIDEO format: finalize storyboard + custom SVGs, then trigger GitHub Actions or local FFmpeg
  const slideDataBase = buildFinalVideoSlideData({
    payload,
    artDirection,
    illustrations,
    thumbnailSpec,
    theme,
    language: result.language || 'EN',
    targetDurationSec,
    aspectRatio,
    sceneCount,
    enableTts,
  });
  const { callbackEngine } = resolveRenderEnginesForChoice(
    artDirection?.chosenEngine || 'HYBRID_STORY'
  );

  const saved = await prisma.$transaction(async (tx) => {
    const content = await tx.content.update({
      where: { id: contentId },
      data: {
        title: payload.title,
        hook: payload.hook,
        body: payload.body,
        hashtags: payload.hashtags,
        contentPillar: payload.contentPillar,
        aiModel: model,
        aiReasoning: payload.reasoning,
        agentTrace: trace,
        contentHash: computeContentHash(payload.body),
      },
    });
    const asset = await tx.mediaAsset.update({
      where: { id: assetId },
      data: {
        title: payload.videoTitle,
        fileName: slugifyName(payload.videoTitle, 'mp4'),
        mimeType: 'video/mp4',
        sizeBytes: 0,
        slideData: {
          ...slideDataBase,
          renderStatus: 'RENDERING',
          renderEngine: callbackEngine,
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

  const dispatchFn =
    deps.dispatchRemotion ||
    (await import('../media/media.service.js')).dispatchRemotionGithubWorkflow;

  if ((githubToken || deps.dispatchRemotion) && !deps.execFileAsync && deps.preferRemotion !== false) {
    const dispatchResult = await dispatchFn({ contentId }, { ...deps, githubToken, env });
    if (dispatchResult?.dispatched) {
      return {
        rendering: true,
        renderEngine: callbackEngine,
        item: {
          ...sanitizeContentForClient(saved.content),
          mediaAsset: sanitizeAssetMetadata(saved.asset),
        },
      };
    }
  }

  // Fallback local render
  const rendered = await renderShortVideoMp4Buffer(
    {
      videoScript: slideDataBase,
      brandName: brandDisplayName,
      authorSubtitle: brand.description,
      brandType: brand.brandType,
      language: saved.content.language || 'EN',
      enableTts,
    },
    deps
  );

  const readyAsset = await prisma.mediaAsset.update({
    where: { id: assetId },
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
      action: 'AI_AGENTIC_VIDEO_GENERATED',
      entityType: 'Content',
      entityId: contentId,
      metadata: {
        brandId: brand.id,
        themeId: theme?.id,
        customSvgCount: illustrations?.length || 0,
      },
    },
    prisma
  );

  return {
    rendering: false,
    renderEngine: 'FFMPEG_LOCAL',
    item: {
      ...sanitizeContentForClient(saved.content),
      mediaAsset: sanitizeAssetMetadata(readyAsset),
    },
  };
}

/**
 * Start a multi-format Agentic Generation run (async HTTP 202 by default for live Studio trace).
 */
export async function startAgenticGeneration(
  userId,
  {
    format = 'VIDEO',
    brandId,
    pillar,
    topic,
    ideaId,
    language = 'EN',
    slideCount = 5,
    targetDurationSec = 45,
    aspectRatio = '9:16',
    sceneCount,
    socialAccountId,
    targetPlatform,
    enableTts = true,
    async: isAsync = true,
  },
  deps = {}
) {
  const prisma = deps.prisma || getPrisma();
  const brand = await getBrandById(userId, brandId, prisma);
  let targetAccountId = brand.defaultAccountId;
  let resolvedPlatform = targetPlatform || 'LINKEDIN';

  if (socialAccountId) {
    const acc = await prisma.socialAccount.findFirst({ where: { id: socialAccountId, userId } });
    if (acc) {
      targetAccountId = acc.id;
      resolvedPlatform = acc.platform;
    }
  }

  let idea = null;
  if (ideaId && prisma.contentIdea?.findFirst) {
    idea = await prisma.contentIdea.findFirst({ where: { id: ideaId, brandId: brand.id } });
    if (!idea) throw new NotFoundError('Content idea not found', 'IDEA_NOT_FOUND');
  }

  const normalizedFormat = ['VIDEO', 'CAROUSEL', 'GRAPHIC', 'TEXT'].includes(format)
    ? format
    : 'TEXT';
  const normalizedAspectRatio = aspectRatio === '16:9' ? '16:9' : '9:16';
  const initialTrace = buildInitialAgentTrace({ format: normalizedFormat });
  const assetType = mapFormatToAssetType(normalizedFormat);

  const created = await prisma.$transaction(async (tx) => {
    const content = await tx.content.create({
      data: {
        brandId: brand.id,
        socialAccountId: targetAccountId,
        targetPlatform: resolvedPlatform,
        ideaId: idea?.id ?? null,
        title: topic ? `${topic.slice(0, 120)}` : `Agentic ${normalizedFormat} Draft`,
        hook: 'Agents orchestrating fresh angle and custom visuals...',
        body: 'Multi-agent pipeline running in background — your content will populate live as each agent finishes.',
        hashtags: ['#SoftwareEngineering'],
        contentPillar: pillar || brand.contentPillars?.[0] || 'Engineering',
        contentType: mapFormatToContentType(normalizedFormat),
        language,
        status: 'DRAFT',
        aiGenerated: true,
        aiModel: 'agent-pipeline',
        agentTrace: initialTrace,
        contentHash: computeContentHash(`${Date.now()}-${topic || format}`),
      },
    });

    let asset = null;
    if (assetType) {
      asset = await tx.mediaAsset.create({
        data: {
          contentId: content.id,
          assetType,
          title: content.title,
          fileName: slugifyName(content.title, assetType === 'CAROUSEL_PDF' ? 'pdf' : assetType === 'GRAPHIC_CARD_PNG' ? 'png' : 'mp4'),
          mimeType:
            assetType === 'CAROUSEL_PDF'
              ? 'application/pdf'
              : assetType === 'GRAPHIC_CARD_PNG'
                ? 'image/png'
                : 'video/mp4',
          sizeBytes: 0,
          slideData:
            normalizedFormat === 'VIDEO'
              ? {
                  renderStatus: 'RENDERING',
                  renderEngine: 'STORY_EXPLAINER_GH_ACTIONS',
                  preferredEngine: 'AUTO_AGENTIC',
                  aspectRatio: normalizedAspectRatio,
                  targetDurationSec,
                  estimatedDurationSec: targetDurationSec,
                }
              : { generating: true },
          binaryData: Buffer.alloc(0),
        },
      });
    }

    return { content, asset };
  });

  const executePipeline = async () => {
    try {
      const result = await runMultiFormatAgentPipeline(
        {
          format: normalizedFormat,
          brand,
          pillar,
          topic: topic || idea?.topic,
          idea,
          language,
          slideCount,
          targetDurationSec,
          aspectRatio: normalizedAspectRatio,
          sceneCount,
          targetPlatform: resolvedPlatform,
          enableTts,
          excludeContentId: created.content.id,
          onCheckpoint: async (traceSnapshot) => {
            await prisma.content
              .update({
                where: { id: created.content.id },
                data: { agentTrace: traceSnapshot },
              })
              .catch(() => {});
          },
        },
        deps
      );

      return await persistCompletedPipelineResult({
        prisma,
        userId,
        contentId: created.content.id,
        assetId: created.asset?.id,
        brand,
        format: normalizedFormat,
        aspectRatio: normalizedAspectRatio,
        targetDurationSec,
        sceneCount,
        enableTts,
        result: { ...result, language },
        deps,
      });
    } catch (err) {
      logger.error('Agentic generation pipeline failed', {
        contentId: created.content.id,
        format: normalizedFormat,
        error: err.message,
      });
      const existing = await prisma.content
        .findFirst({ where: { id: created.content.id }, select: { agentTrace: true } })
        .catch(() => null);
      const failedTrace = {
        ...(existing?.agentTrace || initialTrace),
        status: 'FAILED',
        error: err.message || 'Agent pipeline failed',
        updatedAt: new Date().toISOString(),
      };
      await prisma.content
        .update({
          where: { id: created.content.id },
          data: { agentTrace: failedTrace },
        })
        .catch(() => {});

      if (created.asset?.id && normalizedFormat === 'VIDEO') {
        await prisma.mediaAsset
          .update({
            where: { id: created.asset.id },
            data: {
              slideData: {
                ...(created.asset.slideData || {}),
                renderStatus: 'FAILED',
                renderError: err.message || 'Agentic pipeline failed',
              },
            },
          })
          .catch(() => {});
      }
      if (!isAsync) throw err;
    }
  };

  if (isAsync) {
    const bgPromise = executePipeline();
    return {
      generating: true,
      rendering: normalizedFormat === 'VIDEO',
      renderEngine: normalizedFormat === 'VIDEO' ? 'STORY_EXPLAINER_GH_ACTIONS' : 'AGENTIC_PIPELINE',
      pipelinePromise: deps.returnPipelinePromise ? bgPromise : undefined,
      item: {
        ...sanitizeContentForClient(created.content),
        mediaAsset: sanitizeAssetMetadata(created.asset),
      },
    };
  }

  return executePipeline();
}

/**
 * Re-run a specific agent step (and downstream stages) for an existing Content draft.
 */
export async function rerunContentAgentStep(
  userId,
  contentId,
  { stepId, instruction = '', language, async: isAsync = true },
  deps = {}
) {
  const prisma = deps.prisma || getPrisma();
  const validStep = AGENT_PIPELINE_STEPS.find((s) => s.id === stepId);
  if (!validStep || stepId === 'manager_init') {
    throw new BadRequestError(`Invalid or non-rerunnable stepId: ${stepId}`, 'INVALID_STEP_ID');
  }

  const content = await prisma.content.findFirst({
    where: { id: contentId, brand: { userId } },
    include: { brand: true, mediaAsset: true },
  });
  if (!content) {
    throw new NotFoundError('Content item not found', 'CONTENT_NOT_FOUND');
  }

  const format = mapContentTypeToFormat(content.contentType);
  if (!validStep.formats.includes(format)) {
    throw new BadRequestError(
      `Step "${stepId}" is not applicable to ${format} posts.`,
      'STEP_FORMAT_MISMATCH'
    );
  }

  const effectiveLanguage = language || content.language || 'EN';
  const slideData =
    content.mediaAsset?.slideData && typeof content.mediaAsset.slideData === 'object'
      ? content.mediaAsset.slideData
      : {};
  const aspectRatio = slideData.aspectRatio === '16:9' ? '16:9' : '9:16';
  const targetDurationSec = Number(slideData.targetDurationSec) || 45;
  const enableTts = slideData.enableTts !== false;

  // Build full complete payload so downstream reruns (ArtDirector / Illustrator / Critic) never lose body/scenes/card fields
  const baseFields = {
    title: content.title,
    hook: content.hook || '',
    body: content.body || '',
    hashtags: Array.isArray(content.hashtags) ? content.hashtags : ['#SoftwareEngineering'],
    contentPillar: content.contentPillar || content.brand?.contentPillars?.[0] || 'Engineering',
    reasoning: content.aiReasoning || 'Agentic pipeline regeneration.',
  };
  const completeExistingPayload =
    format === 'GRAPHIC'
      ? { ...baseFields, card: slideData }
      : format === 'CAROUSEL' || format === 'VIDEO'
        ? { ...baseFields, ...slideData }
        : baseFields;

  const runningTrace = buildInitialAgentTrace({
    format,
    existingTrace: content.agentTrace,
    startFromStep: stepId,
  });

  const updatedInitial = await prisma.content.update({
    where: { id: content.id },
    data: {
      language: effectiveLanguage,
      agentTrace: runningTrace,
    },
    include: { mediaAsset: true },
  });

  if (format === 'VIDEO' && content.mediaAsset?.id) {
    const updatedSlide = {
      ...slideData,
      language: effectiveLanguage,
      renderStatus: 'RENDERING',
      renderError: null,
    };
    const refreshedAsset = await prisma.mediaAsset.update({
      where: { id: content.mediaAsset.id },
      data: {
        sizeBytes: 0,
        slideData: updatedSlide,
      },
    });
    updatedInitial.mediaAsset = refreshedAsset;
  } else if (content.mediaAsset?.id) {
    const refreshedAsset = await prisma.mediaAsset.update({
      where: { id: content.mediaAsset.id },
      data: {
        slideData: {
          ...slideData,
          generating: true,
        },
      },
    });
    updatedInitial.mediaAsset = refreshedAsset;
  }

  const executeRerun = async () => {
    try {
      const result = await runMultiFormatAgentPipeline(
        {
          format,
          brand: content.brand,
          pillar: content.contentPillar || undefined,
          topic: content.title,
          language: effectiveLanguage,
          slideCount: Array.isArray(slideData.slides) ? slideData.slides.length : 5,
          targetDurationSec,
          aspectRatio,
          targetPlatform: content.targetPlatform || 'LINKEDIN',
          enableTts,
          existingTrace: content.agentTrace,
          existingPayload: completeExistingPayload,
          startFromStep: stepId,
          stepInstruction: instruction,
          excludeContentId: content.id,
          onCheckpoint: async (traceSnapshot) => {
            await prisma.content
              .update({
                where: { id: content.id },
                data: { agentTrace: traceSnapshot },
              })
              .catch(() => {});
          },
        },
        deps
      );

      return await persistCompletedPipelineResult({
        prisma,
        userId,
        contentId: content.id,
        assetId: content.mediaAsset?.id,
        brand: content.brand,
        format,
        aspectRatio,
        targetDurationSec,
        enableTts,
        result: { ...result, language: effectiveLanguage },
        deps,
      });
    } catch (err) {
      logger.error('Step rerun failed', { contentId: content.id, stepId, error: err.message });
      const latest = await prisma.content
        .findFirst({ where: { id: content.id }, select: { agentTrace: true } })
        .catch(() => null);
      await prisma.content
        .update({
          where: { id: content.id },
          data: {
            agentTrace: {
              ...(latest?.agentTrace || runningTrace),
              status: 'FAILED',
              error: err.message || 'Step rerun failed',
              updatedAt: new Date().toISOString(),
            },
          },
        })
        .catch(() => {});
      if (!isAsync) throw err;
    }
  };

  if (isAsync) {
    const bgPromise = executeRerun();
    return {
      generating: true,
      rendering: format === 'VIDEO',
      pipelinePromise: deps.returnPipelinePromise ? bgPromise : undefined,
      item: {
        ...sanitizeContentForClient(updatedInitial),
        mediaAsset: sanitizeAssetMetadata(updatedInitial.mediaAsset),
      },
    };
  }

  return executeRerun();
}
