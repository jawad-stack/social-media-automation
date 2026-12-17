import {
  createManualDraft,
  formatCopyReadyPost,
  generateAndSaveDraft,
  getContentById,
  listContents,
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
