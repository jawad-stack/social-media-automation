import PDFDocument from 'pdfkit';
import { Resvg } from '@resvg/resvg-js';
import { normalizeSvgForInlineEmbed } from '../agent-pipeline/svgSanitizer.js';

/**
 * Editorial palette with optional ArtDirector theme override.
 */
function getPalette(brandType, customTheme = null) {
  if (customTheme?.pdfPalette) {
    return customTheme.pdfPalette;
  }
  return {
    bg: '#0A0E17',
    surface: '#111827',
    emerald: '#10B981',
    emeraldText: '#052E16',
    cyan: '#38BDF8',
    textPrimary: '#F8FAFC',
    textSecondary: '#94A3B8',
    divider: '#1E293B',
    border: brandType === 'COMPANY' ? '#10B981' : '#38BDF8',
  };
}

/**
 * Strip characters outside WinAnsi/Latin-1 so PDFKit's built-in Helvetica never renders broken glyph boxes.
 */
function sanitizePdfText(text = '') {
  return String(text)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '')
    .replace(/\s+\n/g, '\n')
    .trim();
}

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getInitials(name = 'JI') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'LI';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Split a headline into lines of styled word tokens so a target `highlightPhrase` renders in cyan.
 */
function tokenizeHighlightedLines(headline = '', highlightPhrase = '', maxCharsPerLine = 22, maxLines = 4) {
  const cleanHeadline = sanitizePdfText(headline);
  const words = cleanHeadline.split(/\s+/).filter(Boolean);
  const phraseWords = sanitizePdfText(highlightPhrase)
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  const isHighlighted = new Array(words.length).fill(false);
  if (phraseWords.length > 0 && phraseWords.length <= words.length) {
    for (let i = 0; i <= words.length - phraseWords.length; i += 1) {
      let matched = true;
      for (let j = 0; j < phraseWords.length; j += 1) {
        const cleanWord = words[i + j].toLowerCase().replace(/[^a-z0-9]/g, '');
        const cleanTarget = phraseWords[j].replace(/[^a-z0-9]/g, '');
        if (!cleanTarget || cleanWord !== cleanTarget) {
          matched = false;
          break;
        }
      }
      if (matched) {
        for (let j = 0; j < phraseWords.length; j += 1) {
          isHighlighted[i + j] = true;
        }
        break;
      }
    }
  }

  const lines = [];
  let currentLine = [];
  let currentLen = 0;

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const nextLen = currentLen === 0 ? word.length : currentLen + 1 + word.length;
    if (nextLen <= maxCharsPerLine) {
      currentLine.push({ text: word, highlight: isHighlighted[i] });
      currentLen = nextLen;
    } else {
      if (currentLine.length > 0) lines.push(currentLine);
      currentLine = [{ text: word, highlight: isHighlighted[i] }];
      currentLen = word.length;
      if (lines.length >= maxLines) break;
    }
  }

  if (currentLine.length > 0 && lines.length < maxLines) {
    lines.push(currentLine);
  }

  return lines;
}

function wrapTextLines(text = '', maxCharsPerLine = 48, maxLines = 4) {
  const words = sanitizePdfText(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function drawPdfHighlightedHeadline(doc, { headline, highlightPhrase, x, startY, fontSize, lineHeight, maxCharsPerLine, palette }) {
  const lines = tokenizeHighlightedLines(headline, highlightPhrase, maxCharsPerLine, 4);
  doc.font('Helvetica-Bold').fontSize(fontSize);

  let y = startY;
  for (const tokens of lines) {
    let cursorX = x;
    for (let i = 0; i < tokens.length; i += 1) {
      const token = tokens[i];
      const textWithSpace = i < tokens.length - 1 ? `${token.text} ` : token.text;
      doc
        .fillColor(token.highlight ? palette.cyan : palette.textPrimary)
        .text(textWithSpace, cursorX, y, { lineBreak: false });
      cursorX += doc.widthOfString(textWithSpace);
    }
    y += lineHeight;
  }
  return y;
}

function drawPdfAuthorFooter(doc, { authorName, authorSubtitle, pageLabel, palette }) {
  doc.moveTo(88, 1185).lineTo(992, 1185).lineWidth(1.5).strokeColor(palette.divider).stroke();

  // Emerald-ringed circular monogram badge
  doc.circle(116, 1246, 28).lineWidth(2.5).fillAndStroke(palette.surface, palette.emerald);
  doc
    .fillColor(palette.textPrimary)
    .font('Helvetica-Bold')
    .fontSize(20)
    .text(getInitials(authorName), 88, 1236, { width: 56, align: 'center' });

  doc
    .fillColor(palette.textPrimary)
    .font('Helvetica-Bold')
    .fontSize(24)
    .text(sanitizePdfText(authorName), 162, 1222, { width: 620, lineBreak: false });

  doc
    .fillColor(palette.textSecondary)
    .font('Helvetica')
    .fontSize(20)
    .text(sanitizePdfText(authorSubtitle).slice(0, 56), 162, 1252, { width: 620, lineBreak: false });

  doc
    .fillColor(palette.cyan)
    .font('Helvetica-Bold')
    .fontSize(24)
    .text(sanitizePdfText(pageLabel), 800, 1234, { width: 192, align: 'right' });
}

/**
 * Render a LinkedIn portrait (1080x1350) PDF carousel matching the reference editorial aesthetic.
 */
export function renderCarouselPdfBuffer({
  eyebrow = 'FULL-STACK ENGINEERING',
  carouselTitle,
  highlightPhrase = '',
  subtitle = 'Real-world lessons from shipping production applications.',
  brandName,
  authorSubtitle = 'Senior Full-Stack & AI Engineer',
  brandType = 'PERSONAL',
  theme = null,
  slides = [],
}) {
  return new Promise((resolve, reject) => {
    const palette = getPalette(brandType, theme);
    const displayAuthor = brandType === 'COMPANY' ? brandName : authorSubtitle.includes('|') ? brandName : brandName;
    const displayRole =
      brandType === 'COMPANY'
        ? 'Technology & Business Automation'
        : authorSubtitle || 'Senior Full-Stack & AI Engineer';

    const doc = new PDFDocument({
      size: [1080, 1350],
      margin: 0,
      info: {
        Title: sanitizePdfText(carouselTitle),
        Author: sanitizePdfText(displayAuthor),
      },
    });

    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const totalSlides = slides.length + 1;

    // --- Slide 1: Editorial Cover ---
    doc.rect(0, 0, 1080, 1350).fill(palette.bg);

    doc
      .fillColor(palette.emerald)
      .font('Helvetica-Bold')
      .fontSize(22)
      .text(sanitizePdfText(eyebrow).toUpperCase(), 88, 300, {
        width: 904,
        characterSpacing: 2.5,
      });

    const afterHeadlineY = drawPdfHighlightedHeadline(doc, {
      headline: carouselTitle,
      highlightPhrase,
      x: 88,
      startY: 350,
      fontSize: 70,
      lineHeight: 84,
      maxCharsPerLine: 20,
      palette,
    });

    const subtitleY = Math.max(afterHeadlineY + 24, 560);
    doc
      .fillColor(palette.textSecondary)
      .font('Helvetica')
      .fontSize(31)
      .text(sanitizePdfText(subtitle), 88, subtitleY, {
        width: 880,
        lineGap: 10,
      });

    const pillY = Math.min(subtitleY + 150, 960);
    doc.roundedRect(88, pillY, 360, 64, 10).fill(palette.emerald);
    doc
      .fillColor(palette.emeraldText)
      .font('Helvetica-Bold')
      .fontSize(22)
      .text('SWIPE TO READ  ->', 88, pillY + 21, {
        width: 360,
        align: 'center',
        characterSpacing: 1.5,
      });

    drawPdfAuthorFooter(doc, {
      authorName: displayAuthor,
      authorSubtitle: displayRole,
      pageLabel: `01 / ${String(totalSlides).padStart(2, '0')}`,
      palette,
    });

    // --- Slides 2..N ---
    slides.forEach((slide, idx) => {
      doc.addPage({ size: [1080, 1350], margin: 0 });
      doc.rect(0, 0, 1080, 1350).fill(palette.bg);

      const badgeText = sanitizePdfText(slide.badge || `LESSON ${String(idx + 1).padStart(2, '0')}`);
      doc
        .fillColor(palette.emerald)
        .font('Helvetica-Bold')
        .fontSize(22)
        .text(badgeText.toUpperCase(), 88, 170, {
          width: 904,
          characterSpacing: 2.5,
        });

      const bodyStartY =
        drawPdfHighlightedHeadline(doc, {
          headline: slide.headline,
          highlightPhrase: slide.highlightPhrase || '',
          x: 88,
          startY: 225,
          fontSize: 56,
          lineHeight: 68,
          maxCharsPerLine: 24,
          palette,
        }) + 36;

      doc
        .fillColor(palette.textSecondary)
        .font('Helvetica')
        .fontSize(33)
        .text(sanitizePdfText(slide.body), 88, Math.max(bodyStartY, 430), {
          width: 904,
          lineGap: 14,
        });

      if (slide.takeaway) {
        doc.roundedRect(88, 880, 904, 195, 16).fill(palette.surface);
        doc.rect(88, 880, 8, 195).fill(palette.emerald);

        doc
          .fillColor(palette.emerald)
          .font('Helvetica-Bold')
          .fontSize(20)
          .text('KEY TAKEAWAY', 124, 912, { width: 830, characterSpacing: 2 });

        doc
          .fillColor(palette.textPrimary)
          .font('Helvetica-Bold')
          .fontSize(28)
          .text(sanitizePdfText(slide.takeaway), 124, 956, {
            width: 830,
            lineGap: 8,
          });
      }

      drawPdfAuthorFooter(doc, {
        authorName: displayAuthor,
        authorSubtitle: displayRole,
        pageLabel: `${String(idx + 2).padStart(2, '0')} / ${String(totalSlides).padStart(2, '0')}`,
        palette,
      });
    });

    doc.end();
  });
}

/**
 * Render a 1200x1200 branded LinkedIn Graphic Card PNG matching the reference editorial aesthetic.
 */
export function renderGraphicCardPngBuffer({
  card,
  brandName,
  authorSubtitle = 'Senior Full-Stack & AI Engineer',
  brandType = 'PERSONAL',
  theme = null,
  customSvg = '',
}) {
  const palette = getPalette(brandType, theme);
  const displayRole =
    brandType === 'COMPANY'
      ? 'Technology & Business Automation'
      : authorSubtitle || 'Senior Full-Stack & AI Engineer';

  const embeddedCustomSvg = customSvg
    ? normalizeSvgForInlineEmbed(customSvg, { x: 642, y: 486, width: 462, height: 420 })
    : '';
  const hasCustomVisual = Boolean(embeddedCustomSvg);

  const headlineLines = tokenizeHighlightedLines(card.headline, card.highlightPhrase || '', 23, 3);
  const headlineLineHeight = 76;
  const headlineStartY = 230;

  const headlineSvg = headlineLines
    .map((tokens, lineIdx) => {
      const y = headlineStartY + lineIdx * headlineLineHeight;
      const tspans = tokens
        .map((t, i) => {
          const text = i < tokens.length - 1 ? `${t.text} ` : t.text;
          const color = t.highlight ? palette.cyan : palette.textPrimary;
          return `<tspan fill="${color}">${escapeXml(text)}</tspan>`;
        })
        .join('');
      return `<text x="96" y="${y}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="62" font-weight="700">${tspans}</text>`;
    })
    .join('\n');

  const subtextStartY = headlineStartY + headlineLines.length * headlineLineHeight + 18;
  const subtextLines = wrapTextLines(card.subtext || '', 50, 2);
  const subtextSvg = subtextLines
    .map(
      (line, idx) =>
        `<text x="96" y="${subtextStartY + idx * 40}" fill="${palette.textSecondary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="28" font-weight="400">${escapeXml(line)}</text>`
    )
    .join('\n');

  const bulletsStartY = Math.max(subtextStartY + subtextLines.length * 40 + 40, 500);
  const bullets = (card.bullets || []).slice(0, 3);
  const cardWidth = hasCustomVisual ? 520 : 1008;
  const wrapWidth = hasCustomVisual ? 25 : 48;
  const bulletsSvg = bullets
    .map((bullet, idx) => {
      const y = bulletsStartY + idx * 116;
      const lines = wrapTextLines(bullet, wrapWidth, 2);
      const textEls = lines
        .map(
          (l, lineIdx) =>
            `<text x="150" y="${y + 40 + lineIdx * 32}" fill="${palette.textPrimary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="${hasCustomVisual ? 22 : 26}" font-weight="500">${escapeXml(l)}</text>`
        )
        .join('\n');

      return `
        <rect x="96" y="${y}" width="${cardWidth}" height="96" rx="14" fill="${palette.surface}" stroke="${palette.divider}" stroke-width="2" />
        <circle cx="126" cy="${y + 48}" r="8" fill="${palette.emerald}" />
        ${textEls}
      `;
    })
    .join('\n');

  const customVisualStage = hasCustomVisual
    ? `
      <rect x="634" y="476" width="478" height="440" rx="22" fill="${palette.surface}" stroke="${palette.cyan}" stroke-width="2.5" />
      ${embeddedCustomSvg}
    `
    : '';

  const pillY = hasCustomVisual ? 948 : Math.min(bulletsStartY + bullets.length * 116 + 18, 956);
  const badgeLabel = sanitizePdfText(card.ctaBadge || 'KEY TAKEAWAYS').toUpperCase();
  const badgeWidth = Math.min(Math.max(badgeLabel.length * 16 + 64, 240), 460);

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <rect width="1200" height="1200" fill="${palette.bg}" />

      <text x="96" y="156" fill="${palette.emerald}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="22" font-weight="700" letter-spacing="3">${escapeXml(
        sanitizePdfText(card.eyebrow || brandName).toUpperCase()
      )}</text>

      ${headlineSvg}
      ${subtextSvg}
      ${bulletsSvg}
      ${customVisualStage}

      <rect x="96" y="${pillY}" width="${badgeWidth}" height="56" rx="10" fill="${palette.emerald}" />
      <text x="${96 + badgeWidth / 2}" y="${pillY + 36}" text-anchor="middle" fill="${palette.emeraldText}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="20" font-weight="700" letter-spacing="1.5">${escapeXml(
        badgeLabel
      )}</text>

      <line x1="96" y1="1055" x2="1104" y2="1055" stroke="${palette.divider}" stroke-width="2" />
      <circle cx="124" cy="1114" r="26" fill="${palette.surface}" stroke="${palette.emerald}" stroke-width="3" />
      <text x="124" y="1122" text-anchor="middle" fill="${palette.textPrimary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="18" font-weight="700">${escapeXml(
        getInitials(brandName)
      )}</text>
      <text x="168" y="1108" fill="${palette.textPrimary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="24" font-weight="700">${escapeXml(
        sanitizePdfText(brandName)
      )}</text>
      <text x="168" y="1138" fill="${palette.textSecondary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="20" font-weight="400">${escapeXml(
        sanitizePdfText(displayRole).slice(0, 52)
      )}</text>
      <text x="1104" y="1122" text-anchor="end" fill="${palette.cyan}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="24" font-weight="700">${escapeXml(
        sanitizePdfText(card.footerTag || '#LinkedIn')
      )}</text>
    </svg>
  `.trim();

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 1200 },
  });
  return resvg.render().asPng();
}

/**
 * Render an individual carousel slide (0 = cover, 1..N = content slide) as a 1080x1350 PNG
 * for Instagram Carousels and Facebook multi-photo carousels.
 */
export function renderCarouselSlidePngBuffer({
  slideData,
  slideIndex = 0,
  brandName,
  authorSubtitle = 'Senior Full-Stack & AI Engineer',
  brandType = 'PERSONAL',
}) {
  const palette = getPalette(brandType, slideData?.theme || null);
  const displayRole =
    brandType === 'COMPANY'
      ? 'Technology & Business Automation'
      : authorSubtitle || 'Senior Full-Stack & AI Engineer';

  const slides = slideData?.slides || [];
  const totalSlides = slides.length + 1;
  const pageLabel = `${String(slideIndex + 1).padStart(2, '0')} / ${String(totalSlides).padStart(2, '0')}`;

  let contentSvg = '';
  if (slideIndex === 0) {
    const headlineLines = tokenizeHighlightedLines(
      slideData.carouselTitle,
      slideData.highlightPhrase || '',
      20,
      4
    );
    const headlineStartY = 360;
    const lineHeight = 82;

    const headlineSvg = headlineLines
      .map((tokens, lineIdx) => {
        const y = headlineStartY + lineIdx * lineHeight;
        const tspans = tokens
          .map((t, i) => {
            const text = i < tokens.length - 1 ? `${t.text} ` : t.text;
            const color = t.highlight ? palette.cyan : palette.textPrimary;
            return `<tspan fill="${color}">${escapeXml(text)}</tspan>`;
          })
          .join('');
        return `<text x="88" y="${y}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="66" font-weight="700">${tspans}</text>`;
      })
      .join('\n');

    const subY = Math.max(headlineStartY + headlineLines.length * lineHeight + 28, 560);
    const subLines = wrapTextLines(slideData.subtitle || '', 44, 3);
    const subSvg = subLines
      .map(
        (line, idx) =>
          `<text x="88" y="${subY + idx * 42}" fill="${palette.textSecondary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="30">${escapeXml(line)}</text>`
      )
      .join('\n');

    const pillY = Math.min(subY + subLines.length * 42 + 48, 960);

    contentSvg = `
      <text x="88" y="300" fill="${palette.emerald}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="22" font-weight="700" letter-spacing="3">${escapeXml(
        sanitizePdfText(slideData.eyebrow || 'ENGINEERING INSIGHTS').toUpperCase()
      )}</text>
      ${headlineSvg}
      ${subSvg}
      <rect x="88" y="${pillY}" width="340" height="60" rx="10" fill="${palette.emerald}" />
      <text x="258" y="${pillY + 38}" text-anchor="middle" fill="${palette.emeraldText}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="22" font-weight="700" letter-spacing="1.5">SWIPE TO READ -&gt;</text>
    `;
  } else {
    const slide = slides[slideIndex - 1] || slides[0];
    const headlineLines = tokenizeHighlightedLines(
      slide?.headline || '',
      slide?.highlightPhrase || '',
      24,
      3
    );
    const headlineStartY = 230;
    const lineHeight = 68;

    const headlineSvg = headlineLines
      .map((tokens, lineIdx) => {
        const y = headlineStartY + lineIdx * lineHeight;
        const tspans = tokens
          .map((t, i) => {
            const text = i < tokens.length - 1 ? `${t.text} ` : t.text;
            const color = t.highlight ? palette.cyan : palette.textPrimary;
            return `<tspan fill="${color}">${escapeXml(text)}</tspan>`;
          })
          .join('');
        return `<text x="88" y="${y}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="54" font-weight="700">${tspans}</text>`;
      })
      .join('\n');

    const bodyStartY = Math.max(headlineStartY + headlineLines.length * lineHeight + 36, 430);
    const bodyLines = wrapTextLines(slide?.body || '', 44, 6);
    const bodySvg = bodyLines
      .map(
        (line, idx) =>
          `<text x="88" y="${bodyStartY + idx * 46}" fill="${palette.textSecondary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="32">${escapeXml(line)}</text>`
      )
      .join('\n');

    const takeawayLines = wrapTextLines(slide?.takeaway || '', 44, 3);
    const hasCustomDiagram =
      slideIndex === 1 &&
      Boolean(slideData?.diagramSvg) &&
      normalizeSvgForInlineEmbed(slideData.diagramSvg, { x: 108, y: 615, width: 864, height: 245 });
    const diagramBoxSvg = hasCustomDiagram
      ? `
        <rect x="88" y="602" width="904" height="266" rx="18" fill="${palette.surface}" stroke="${palette.cyan}" stroke-width="2" />
        ${normalizeSvgForInlineEmbed(slideData.diagramSvg, { x: 108, y: 614, width: 864, height: 242 })}
      `
      : '';
    const takeawaySvg = slide?.takeaway
      ? `
        <rect x="88" y="886" width="904" height="190" rx="16" fill="${palette.surface}" />
        <rect x="88" y="886" width="8" height="190" fill="${palette.emerald}" />
        <text x="124" y="930" fill="${palette.emerald}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="20" font-weight="700" letter-spacing="2">KEY TAKEAWAY</text>
        ${takeawayLines
          .map(
            (line, idx) =>
              `<text x="124" y="${974 + idx * 38}" fill="${palette.textPrimary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="27" font-weight="700">${escapeXml(line)}</text>`
          )
          .join('\n')}
      `
      : '';

    contentSvg = `
      <text x="88" y="170" fill="${palette.emerald}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="22" font-weight="700" letter-spacing="3">${escapeXml(
        sanitizePdfText(slide?.badge || `SLIDE ${slideIndex + 1}`).toUpperCase()
      )}</text>
      ${headlineSvg}
      ${bodySvg}
      ${diagramBoxSvg}
      ${takeawaySvg}
    `;
  }

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
      <rect width="1080" height="1350" fill="${palette.bg}" />
      ${contentSvg}
      <line x1="88" y1="1185" x2="992" y2="1185" stroke="${palette.divider}" stroke-width="2" />
      <circle cx="116" cy="1246" r="28" fill="${palette.surface}" stroke="${palette.emerald}" stroke-width="3" />
      <text x="116" y="1254" text-anchor="middle" fill="${palette.textPrimary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="19" font-weight="700">${escapeXml(
        getInitials(brandName)
      )}</text>
      <text x="162" y="1240" fill="${palette.textPrimary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="24" font-weight="700">${escapeXml(
        sanitizePdfText(brandName)
      )}</text>
      <text x="162" y="1270" fill="${palette.textSecondary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="20">${escapeXml(
        sanitizePdfText(displayRole).slice(0, 52)
      )}</text>
      <text x="992" y="1254" text-anchor="end" fill="${palette.cyan}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="24" font-weight="700">${escapeXml(
        pageLabel
      )}</text>
    </svg>
  `.trim();

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 1080 },
  });
  return resvg.render().asPng();
}

/**
 * Render a 1080x1920 vertical 9:16 Instagram Story card PNG (Poll / Behind-the-Scenes / Quick Tip).
 */
export function renderStoryCardPngBuffer({
  story,
  brandName = 'Jawad Iqbal',
  authorSubtitle = 'Senior Full-Stack & AI Engineer',
  brandType = 'PERSONAL',
}) {
  const palette = getPalette(brandType);
  const displayRole =
    brandType === 'PERSONAL'
      ? 'Senior Full-Stack & AI Engineer'
      : authorSubtitle || 'Technology & Automation Solutions';

  const storyType = story?.storyType || 'QUICK_TIP';
  const isYouTubePromo = storyType === 'YOUTUBE_PROMO';
  const modeLabel = isYouTubePromo
    ? 'NEW YOUTUBE VIDEO'
    : storyType === 'POLL'
      ? 'COMMUNITY POLL'
      : storyType === 'BEHIND_THE_SCENES'
        ? 'BEHIND THE SCENES'
        : 'QUICK TIP';
  const badgeColor = isYouTubePromo ? '#EF4444' : palette.emerald;
  const ctaFillColor = isYouTubePromo ? '#EF4444' : palette.emerald;
  const ctaTextColor = isYouTubePromo ? '#FFFFFF' : '#04150e';
  const eyebrow = sanitizePdfText(story?.eyebrow || 'ENGINEERING NOTE').toUpperCase();

  const headlineLines = tokenizeHighlightedLines(
    story?.headline || 'Real Production Lessons',
    story?.highlightPhrase || '',
    20,
    4
  );
  const headlineStartY = 360;
  const headlineLineHeight = 76;
  const headlineSvg = headlineLines
    .map((lineTokens, lineIdx) => {
      const y = headlineStartY + lineIdx * headlineLineHeight;
      const tspans = lineTokens
        .map(
          (tok) =>
            `<tspan fill="${tok.highlighted ? palette.cyan : palette.textPrimary}">${escapeXml(
              tok.text
            )}</tspan>`
        )
        .join('');
      return `<text x="88" y="${y}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="62" font-weight="800">${tspans}</text>`;
    })
    .join('\n');

  const bodyYStart = headlineStartY + headlineLines.length * headlineLineHeight + 36;
  const bodyLines = wrapTextLines(story?.body || '', 34, 5);
  const bodySvg = bodyLines
    .map(
      (line, idx) =>
        `<text x="88" y="${bodyYStart + idx * 46}" fill="${palette.textSecondary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="32">${escapeXml(
          line
        )}</text>`
    )
    .join('\n');

  const options = Array.isArray(story?.pollOptions) ? story.pollOptions.slice(0, 3) : [];
  const cardTopY = Math.max(930, bodyYStart + bodyLines.length * 46 + 44);
  const optionsSvg = options
    .map((opt, idx) => {
      const optY = cardTopY + idx * 124;
      const optPrefix = storyType === 'POLL' ? (idx === 0 ? 'A' : idx === 1 ? 'B' : 'C') : `0${idx + 1}`;
      const optLines = wrapTextLines(opt, 30, 2);
      return `
        <rect x="88" y="${optY}" width="904" height="102" rx="20" fill="${palette.surface}" stroke="${idx === 0 ? palette.emerald : palette.divider}" stroke-width="2" />
        <circle cx="142" cy="${optY + 51}" r="24" fill="${palette.bg}" stroke="${palette.cyan}" stroke-width="2.5" />
        <text x="142" y="${optY + 59}" text-anchor="middle" fill="${palette.cyan}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="22" font-weight="800">${escapeXml(
          optPrefix
        )}</text>
        ${optLines
          .map(
            (l, li) =>
              `<text x="188" y="${optY + (optLines.length === 1 ? 60 : 44 + li * 34)}" fill="${palette.textPrimary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="28" font-weight="700">${escapeXml(
                l
              )}</text>`
          )
          .join('\n')}
      `;
    })
    .join('\n');

  const ctaPill = sanitizePdfText(story?.ctaPill || 'REPLY WITH YOUR TAKE').toUpperCase();
  const ctaWidth = Math.min(540, Math.max(300, ctaPill.length * 16 + 76));

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
      <rect width="1080" height="1920" fill="${palette.bg}" />
      <rect x="88" y="180" width="340" height="44" rx="22" fill="${palette.surface}" stroke="${badgeColor}" stroke-width="2" />
      <text x="258" y="209" text-anchor="middle" fill="${badgeColor}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="20" font-weight="800" letter-spacing="2.5">${escapeXml(
        modeLabel
      )}</text>
      <text x="88" y="280" fill="${palette.cyan}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="22" font-weight="700" letter-spacing="3">${escapeXml(
        eyebrow
      )}</text>
      ${headlineSvg}
      ${bodySvg}
      ${optionsSvg}
      <rect x="88" y="1510" width="${ctaWidth}" height="68" rx="16" fill="${ctaFillColor}" />
      <text x="${88 + ctaWidth / 2}" y="1553" text-anchor="middle" fill="${ctaTextColor}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="24" font-weight="800" letter-spacing="1.8">${escapeXml(
        ctaPill
      )}</text>
      <line x1="88" y1="1685" x2="992" y2="1685" stroke="${palette.divider}" stroke-width="2" />
      <circle cx="122" cy="1754" r="32" fill="${palette.surface}" stroke="${palette.emerald}" stroke-width="3" />
      <text x="122" y="1763" text-anchor="middle" fill="${palette.textPrimary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="22" font-weight="700">${escapeXml(
        getInitials(brandName)
      )}</text>
      <text x="174" y="1748" fill="${palette.textPrimary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="28" font-weight="700">${escapeXml(
        sanitizePdfText(brandName)
      )}</text>
      <text x="174" y="1782" fill="${palette.textSecondary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="22">${escapeXml(
        sanitizePdfText(displayRole).slice(0, 48)
      )}</text>
    </svg>
  `.trim();

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 1080 },
  });
  return resvg.render().asPng();
}
