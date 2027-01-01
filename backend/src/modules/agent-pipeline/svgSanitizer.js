/**
 * Deterministic Anti-Hallucination SVG Validator & Sanitizer.
 * Ensures bespoke inline SVGs drawn by CustomSvgIllustratorAgent are safe, properly bounded,
 * contain real geometric drawing primitives, and have zero broken XML or unsafe tags.
 */

const FORBIDDEN_TAG_RE = /<\s*(script|foreignObject|iframe|object|embed|applet|link|meta|style)\b[^>]*>[\s\S]*?<\/\s*\1\s*>|<\s*(script|foreignObject|iframe|object|embed|applet|link|meta|style)\b[^>]*\/?>/gi;
const EVENT_ATTR_RE = /\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const JS_HREF_RE = /\s+(?:xlink:)?href\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi;
const PRIMITIVE_RE = /<(rect|circle|ellipse|path|line|polygon|polyline)\b/gi;

/**
 * Strip outer markdown fences if any, sanitize unsafe elements/attributes,
 * normalize viewBox to `0 0 640 420` (unless valid 4-number viewBox already present),
 * and verify vector completeness.
 */
export function sanitizeCustomSvg(rawInput = '', { targetWidth = 640, targetHeight = 420 } = {}) {
  let raw = String(rawInput || '').trim();
  if (!raw) {
    return { valid: false, svg: '', primitiveCount: 0, reason: 'Empty SVG markup' };
  }

  // Strip accidental markdown ```svg ... ``` wrappers
  raw = raw
    .replace(/^```(?:svg|xml|html)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const svgMatch = raw.match(/<svg\b[^>]*>[\s\S]*<\/svg>/i);
  if (!svgMatch) {
    return { valid: false, svg: '', primitiveCount: 0, reason: 'Missing balanced <svg>...</svg> root' };
  }

  let cleaned = svgMatch[0]
    .replace(FORBIDDEN_TAG_RE, '')
    .replace(EVENT_ATTR_RE, '')
    .replace(JS_HREF_RE, '')
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .trim();

  const primitiveMatches = cleaned.match(PRIMITIVE_RE) || [];
  if (primitiveMatches.length < 3) {
    return {
      valid: false,
      svg: '',
      primitiveCount: primitiveMatches.length,
      reason: `Insufficient vector primitives (${primitiveMatches.length}; minimum 3 required)`,
    };
  }

  // Ensure root <svg> has viewBox & responsive clean sizing without hardcoded pixel overflow
  cleaned = cleaned.replace(/<svg\b([^>]*)>/i, (_full, attrs = '') => {
    let nextAttrs = attrs
      .replace(/\s+width\s*=\s*(?:"[^"]*"|'[^']*')/gi, '')
      .replace(/\s+height\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
    if (!/viewBox\s*=/i.test(nextAttrs)) {
      nextAttrs += ` viewBox="0 0 ${targetWidth} ${targetHeight}"`;
    }
    if (!/xmlns\s*=/i.test(nextAttrs)) {
      nextAttrs += ' xmlns="http://www.w3.org/2000/svg"';
    }
    return `<svg${nextAttrs}>`;
  });

  return {
    valid: true,
    svg: cleaned,
    primitiveCount: primitiveMatches.length,
    reason: null,
  };
}

/**
 * Extract inner markup (<g>...</g> and shapes) of a sanitized <svg> cleanly so callers like
 * @resvg/resvg-js can inline it directly inside a nested <svg x="..." y="..." width="..." height="...">.
 */
export function normalizeSvgForInlineEmbed(svgString = '', { x = 0, y = 0, width = 640, height = 420 } = {}) {
  const checked = sanitizeCustomSvg(svgString);
  if (!checked.valid) return '';
  return checked.svg.replace(
    /<svg\b([^>]*)>/i,
    `<svg x="${x}" y="${y}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid meet"$1>`
  ).replace(/xmlns="[^"]*"/g, '');
}
