import {
  createManualDraft,
  formatCopyReadyPost,
  generateAndSaveDraft,
  getContentById,
  listContents,
  listManualPublishingQueue,
  markContentManuallyPublished,
  publishContentToDestination,
  regenerateContentDraft,
  updateContentDraft,
} from './content.service.js';

export async function handleListContent(req, res, next) {
  try {
    const items = await listContents(req.user.id, req.query);
    res.status(200).json({ success: true, data: { items } });
  } catch (error) {
    next(error);
  }
}

export async function handleGetContent(req, res, next) {
  try {
    const item = await getContentById(req.user.id, req.params.id);
    res.status(200).json({
      success: true,
      data: {
        item,
        copyReadyText: formatCopyReadyPost(item),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function handleGenerateContent(req, res, next) {
  try {
    const item = await generateAndSaveDraft(req.user.id, req.body);
    res.status(201).json({
      success: true,
      data: {
        item,
        copyReadyText: formatCopyReadyPost(item),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function handleCreateContent(req, res, next) {
  try {
    const item = await createManualDraft(req.user.id, req.body);
    res.status(201).json({
      success: true,
      data: {
        item,
        copyReadyText: formatCopyReadyPost(item),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function handleUpdateContent(req, res, next) {
  try {
    const item = await updateContentDraft(req.user.id, req.params.id, req.body);
    res.status(200).json({
      success: true,
      data: {
        item,
        copyReadyText: formatCopyReadyPost(item),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function handleRegenerateContent(req, res, next) {
  try {
    const item = await regenerateContentDraft(req.user.id, req.params.id, req.body);
    res.status(200).json({
      success: true,
      data: {
        item,
        copyReadyText: formatCopyReadyPost(item),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function handleManualQueue(req, res, next) {
  try {
    const items = await listManualPublishingQueue(req.user.id);
    res.status(200).json({ success: true, data: { items } });
  } catch (error) {
    next(error);
  }
}

export async function handleMarkPublished(req, res, next) {
  try {
    const item = await markContentManuallyPublished(req.user.id, req.params.id, req.body);
    res.status(200).json({ success: true, data: { item } });
  } catch (error) {
    next(error);
  }
}

export async function handlePublishContentAnyPlatform(req, res, next) {
  try {
    const result = await publishContentToDestination(req.user.id, req.params.id, {
      socialAccountIds: req.body?.socialAccountIds,
    });
    const item = result?.item || result;
    res.status(200).json({
      success: true,
      data: {
        item,
        ...(Array.isArray(result?.results) ? { results: result.results } : {}),
      },
    });
  } catch (error) {
    next(error);
  }
}
