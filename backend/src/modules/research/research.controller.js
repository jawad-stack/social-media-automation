import {
  discoverTopicsForBrand,
  generateAiIdeasForBrand,
  listContentIdeas,
  updateContentIdeaStatus,
} from './research.service.js';

export async function handleListIdeas(req, res, next) {
  try {
    const ideas = await listContentIdeas(req.user.id, req.query);
    res.status(200).json({ success: true, data: { ideas } });
  } catch (error) {
    next(error);
  }
}

export async function handleDiscoverTopics(req, res, next) {
  try {
    const result = await discoverTopicsForBrand(req.user.id, req.body.brandId, req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function handleGenerateAiIdeas(req, res, next) {
  try {
    const ideas = await generateAiIdeasForBrand(req.user.id, req.body.brandId, req.body);
    res.status(201).json({ success: true, data: { ideas } });
  } catch (error) {
    next(error);
  }
}

export async function handleUpdateIdeaStatus(req, res, next) {
  try {
    const idea = await updateContentIdeaStatus(req.user.id, req.params.id, req.body.status);
    res.status(200).json({ success: true, data: { idea } });
  } catch (error) {
    next(error);
  }
}
