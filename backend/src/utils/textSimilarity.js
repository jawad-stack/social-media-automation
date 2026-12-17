import { sha256Hex } from './crypto.js';

/**
 * Normalize text for duplicate and similarity comparisons.
 * @param {string} text
 * @returns {string}
 */
export function normalizeText(text = '') {
  return text
    .toLowerCase()
    .replace(/#[\w]+/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Deterministic SHA-256 hash of normalized post text for exact duplicate detection.
 * @param {string} text
 * @returns {string}
 */
export function computeContentHash(text) {
  return sha256Hex(normalizeText(text));
}

function buildTokenSet(text, ngramSize = 1) {
  const words = normalizeText(text).split(' ').filter(Boolean);
  if (words.length === 0) {
    return new Set();
  }
  if (ngramSize <= 1 || words.length < ngramSize) {
    return new Set(words);
  }
  const grams = new Set();
  for (let i = 0; i <= words.length - ngramSize; i += 1) {
    grams.add(words.slice(i, i + ngramSize).join(' '));
  }
  return grams;
}

/**
 * Compute Jaccard similarity (0..1) between two texts using word or n-gram sets.
 * @param {string} textA
 * @param {string} textB
 * @param {number} [ngramSize=1]
 * @returns {number}
 */
export function computeSimilarity(textA, textB, ngramSize = 1) {
  const setA = buildTokenSet(textA, ngramSize);
  const setB = buildTokenSet(textB, ngramSize);
  if (setA.size === 0 || setB.size === 0) {
    return 0;
  }

  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) {
      intersection += 1;
    }
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Detect exact or near-duplicate posts/hooks against prior brand content.
 * @param {{ hook?: string, body: string }} candidate
 * @param {Array<{ id: string, title?: string, hook?: string|null, body: string, contentHash?: string|null }>} existingPosts
 * @param {{ bodyThreshold?: number, hookThreshold?: number }} [thresholds]
 */
export function findDuplicateOrSimilarPost(
  candidate,
  existingPosts = [],
  { bodyThreshold = 0.58, hookThreshold = 0.7 } = {}
) {
  const candidateHash = computeContentHash(candidate.body);

  for (const existing of existingPosts) {
    const existingHash = existing.contentHash || computeContentHash(existing.body);
    if (existingHash === candidateHash) {
      return {
        isDuplicate: true,
        reason: 'EXACT_DUPLICATE',
        similarity: 1,
        matchedPostId: existing.id,
        matchedTitle: existing.title || null,
      };
    }

    const wordSim = computeSimilarity(candidate.body, existing.body, 1);
    const trigramSim = computeSimilarity(candidate.body, existing.body, 3);
    const combinedBodySim = wordSim * 0.5 + trigramSim * 0.5;

    if (combinedBodySim >= bodyThreshold) {
      return {
        isDuplicate: true,
        reason: 'BODY_TOO_SIMILAR',
        similarity: Number(combinedBodySim.toFixed(3)),
        matchedPostId: existing.id,
        matchedTitle: existing.title || null,
      };
    }

    if (candidate.hook && existing.hook) {
      const hookSim = computeSimilarity(candidate.hook, existing.hook, 1);
      if (hookSim >= hookThreshold) {
        return {
          isDuplicate: true,
          reason: 'HOOK_TOO_SIMILAR',
          similarity: Number(hookSim.toFixed(3)),
          matchedPostId: existing.id,
          matchedTitle: existing.title || null,
        };
      }
    }
  }

  return { isDuplicate: false, similarity: 0 };
}
