import {
  attachUploadedImageToContent,
  generateCarouselPost,
  generateGraphicCardPost,
  getMediaAssetFile,
} from './media.service.js';

export async function handleGenerateCarousel(req, res, next) {
  try {
    const result = await generateCarouselPost(req.user.id, req.body);
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function handleGenerateGraphicCard(req, res, next) {
  try {
    const result = await generateGraphicCardPost(req.user.id, req.body);
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function handleUploadImage(req, res, next) {
  try {
    const asset = await attachUploadedImageToContent(req.user.id, req.body);
    res.status(200).json({ success: true, data: { mediaAsset: asset } });
  } catch (error) {
    next(error);
  }
}

export async function handleGetMediaFile(req, res, next) {
  try {
    const asset = await getMediaAssetFile(req.user.id, req.params.contentId);
    const disposition = req.query.download === '1' ? 'attachment' : 'inline';
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Content-Disposition', `${disposition}; filename="${asset.fileName}"`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.status(200).send(Buffer.from(asset.binaryData));
  } catch (error) {
    next(error);
  }
}
