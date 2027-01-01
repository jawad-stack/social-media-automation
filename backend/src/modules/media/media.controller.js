import {
  attachUploadedImageToContent,
  generateCarouselPost,
  generateGraphicCardPost,
  generateInstagramPromoStoryFromVideo,
  generateShortVideoPost,
  getAuthenticatedMediaSlidePng,
  getMediaAssetFile,
  getMediaThumbnailPng,
  getSignedPublicMediaFile,
  suggestKaagazTopicIdeas,
} from './media.service.js';

function sendBinaryWithRange(req, res, { buffer, mimeType, fileName, disposition, cacheControl }) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const total = buf.length;
  res.setHeader('Content-Type', mimeType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', cacheControl);
  if (disposition && fileName) {
    res.setHeader('Content-Disposition', `${disposition}; filename="${fileName}"`);
  }

  const rangeHeader = req.headers?.range;
  if (rangeHeader && typeof rangeHeader === 'string') {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (match) {
      const start = match[1] ? Number.parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(Number.parseInt(match[2], 10), total - 1) : total - 1;
      if (start < total && start <= end) {
        const chunk = buf.subarray(start, end + 1);
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
        res.setHeader('Content-Length', chunk.length);
        return res.send(chunk);
      }
    }
  }

  res.setHeader('Content-Length', total);
  return res.status(200).send(buf);
}

export async function handleGenerateVideo(req, res, next) {
  try {
    const result = await generateShortVideoPost(req.user.id, req.body);
    res.status(result?.rendering || result?.generating ? 202 : 201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function handleSuggestKaagazIdeas(req, res, next) {
  try {
    const result = await suggestKaagazTopicIdeas(req.user.id, req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function handleGenerateCarousel(req, res, next) {
  try {
    const result = await generateCarouselPost(req.user.id, req.body);
    res.status(result?.generating ? 202 : 201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function handleGenerateGraphicCard(req, res, next) {
  try {
    const result = await generateGraphicCardPost(req.user.id, req.body);
    res.status(result?.generating ? 202 : 201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function handleGeneratePromoStoryFromVideo(req, res, next) {
  try {
    const result = await generateInstagramPromoStoryFromVideo(req.user.id, req.body);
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
    return sendBinaryWithRange(req, res, {
      buffer: asset.binaryData,
      mimeType: asset.mimeType,
      fileName: asset.fileName,
      disposition,
      cacheControl: 'private, max-age=300',
    });
  } catch (error) {
    next(error);
  }
}

export async function handleGetCarouselSlide(req, res, next) {
  try {
    const file = await getAuthenticatedMediaSlidePng(
      req.user.id,
      req.params.contentId,
      req.params.slideIndex
    );
    return sendBinaryWithRange(req, res, {
      buffer: file.buffer,
      mimeType: file.mimeType,
      fileName: file.fileName,
      disposition: 'inline',
      cacheControl: 'private, max-age=300',
    });
  } catch (error) {
    next(error);
  }
}

export async function handleGetThumbnail(req, res, next) {
  try {
    const file = await getMediaThumbnailPng(req.user.id, req.params.contentId);
    const disposition = req.query.download === '1' ? 'attachment' : 'inline';
    return sendBinaryWithRange(req, res, {
      buffer: file.buffer,
      mimeType: file.mimeType,
      fileName: file.fileName,
      disposition,
      cacheControl: 'no-store',
    });
  } catch (error) {
    next(error);
  }
}

export async function handlePublicSignedMedia(req, res, next) {
  try {
    const { contentId, slideIndex } = req.params;
    const { exp, sig } = req.query;
    const file = await getSignedPublicMediaFile({ contentId, slideIndex, exp, sig });
    return sendBinaryWithRange(req, res, {
      buffer: file.buffer,
      mimeType: file.mimeType,
      fileName: file.fileName,
      disposition: 'inline',
      cacheControl: 'public, max-age=300',
    });
  } catch (error) {
    next(error);
  }
}
