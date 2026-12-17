import PDFDocument from 'pdfkit';
import { Resvg } from '@resvg/resvg-js';

function getPalette(brandType) {
  if (brandType === 'COMPANY') {
    return {
      bg: '#0B1F3A',
      surface: '#112B4F',
      accent: '#10B981',
      accentSoft: '#064E3B',
      textPrimary: '#F8FAFC',
      textSecondary: '#CBD5E1',
      border: '#1E3A5F',
    };
  }
  return {
    bg: '#0F172A',
    surface: '#1E293B',
    accent: '#38BDF8',
    accentSoft: '#0C4A6E',
    textPrimary: '#F8FAFC',
    textSecondary: '#CBD5E1',
    border: '#334155',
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

function wrapTextLines(text = '', maxCharsPerLine = 38, maxLines = 4) {
  const words = String(text).trim().split(/\s+/).filter(Boolean);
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

/**
 * Render a LinkedIn portrait (1080x1350) PDF carousel buffer from structured slides.
 * @param {{ carouselTitle: string, subtitle?: string, brandName: string, brandType?: string, slides: Array<{ badge?: string, headline: string, body: string, takeaway?: string }> }} params
 * @returns {Promise<Buffer>}
 */
export function renderCarouselPdfBuffer({
  carouselTitle,
  subtitle = 'Swipe to explore key takeaways ->',
  brandName,
  brandType = 'PERSONAL',
  slides = [],
}) {
  return new Promise((resolve, reject) => {
    const palette = getPalette(brandType);
    const doc = new PDFDocument({
      size: [1080, 1350],
      margin: 0,
      info: {
        Title: sanitizePdfText(carouselTitle),
        Author: sanitizePdfText(brandName),
      },
    });

    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const totalSlides = slides.length + 1;

    // --- Slide 1: Cover ---
    doc.rect(0, 0, 1080, 1350).fill(palette.bg);
    doc.rect(84, 96, 912, 8).fill(palette.accent);

    doc
      .fillColor(palette.accent)
      .font('Helvetica-Bold')
      .fontSize(26)
      .text(sanitizePdfText(brandName).toUpperCase(), 84, 150, { width: 912 });

    doc
      .fillColor(palette.textPrimary)
      .font('Helvetica-Bold')
      .fontSize(68)
      .text(sanitizePdfText(carouselTitle), 84, 320, {
        width: 912,
        lineGap: 14,
      });

    doc
      .roundedRect(84, 1020, 912, 110, 18)
      .fill(palette.surface);

    doc
      .fillColor(palette.accent)
      .font('Helvetica-Bold')
      .fontSize(28)
      .text(sanitizePdfText(subtitle), 120, 1060, { width: 840 });

    doc
      .fillColor(palette.textSecondary)
      .font('Helvetica')
      .fontSize(22)
      .text(`01 / ${String(totalSlides).padStart(2, '0')}`, 84, 1230, {
        width: 912,
        align: 'right',
      });

    // --- Content Slides ---
    slides.forEach((slide, idx) => {
      doc.addPage({ size: [1080, 1350], margin: 0 });
      doc.rect(0, 0, 1080, 1350).fill(palette.bg);
      doc.rect(84, 96, 160, 8).fill(palette.accent);

      const badgeText = sanitizePdfText(slide.badge || `SLIDE ${String(idx + 2).padStart(2, '0')}`);
      doc
        .fillColor(palette.accent)
        .font('Helvetica-Bold')
        .fontSize(24)
        .text(badgeText.toUpperCase(), 84, 140, { width: 912 });

      doc
        .fillColor(palette.textPrimary)
        .font('Helvetica-Bold')
        .fontSize(52)
        .text(sanitizePdfText(slide.headline), 84, 220, {
          width: 912,
          lineGap: 10,
        });

      doc
        .fillColor(palette.textSecondary)
        .font('Helvetica')
        .fontSize(34)
        .text(sanitizePdfText(slide.body), 84, 480, {
          width: 912,
          lineGap: 14,
        });

      if (slide.takeaway) {
        doc.roundedRect(84, 930, 912, 200, 20).fill(palette.surface);
        doc.rect(84, 930, 10, 200).fill(palette.accent);

        doc
          .fillColor(palette.accent)
          .font('Helvetica-Bold')
          .fontSize(22)
          .text('KEY TAKEAWAY', 124, 960, { width: 840 });

        doc
          .fillColor(palette.textPrimary)
          .font('Helvetica-Bold')
          .fontSize(28)
          .text(sanitizePdfText(slide.takeaway), 124, 1005, {
            width: 840,
            lineGap: 8,
          });
      }

      doc
        .fillColor(palette.textSecondary)
        .font('Helvetica')
        .fontSize(22)
        .text(sanitizePdfText(brandName), 84, 1230, { width: 600 });

      doc
        .fillColor(palette.textSecondary)
        .font('Helvetica-Bold')
        .fontSize(22)
        .text(
          `${String(idx + 2).padStart(2, '0')} / ${String(totalSlides).padStart(2, '0')}`,
          84,
          1230,
          { width: 912, align: 'right' }
        );
    });

    doc.end();
  });
}

/**
 * Render a 1200x1200 branded LinkedIn Graphic Card PNG using Resvg.
 * @param {{ card: { eyebrow: string, headline: string, subtext?: string, bullets?: string[], footerTag?: string }, brandName: string, brandType?: string }} params
 * @returns {Buffer}
 */
export function renderGraphicCardPngBuffer({ card, brandName, brandType = 'PERSONAL' }) {
  const palette = getPalette(brandType);
  const headlineLines = wrapTextLines(card.headline, 26, 3);
  const subtextLines = wrapTextLines(card.subtext || '', 48, 2);
  const bullets = (card.bullets || []).slice(0, 3);

  const headlineSvg = headlineLines
    .map(
      (line, idx) =>
        `<text x="90" y="${290 + idx * 78}" fill="${palette.textPrimary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="62" font-weight="700">${escapeXml(line)}</text>`
    )
    .join('\n');

  const subtextStartY = 300 + headlineLines.length * 78;
  const subtextSvg = subtextLines
    .map(
      (line, idx) =>
        `<text x="90" y="${subtextStartY + idx * 42}" fill="${palette.textSecondary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="30" font-weight="400">${escapeXml(line)}</text>`
    )
    .join('\n');

  const bulletsStartY = Math.max(580, subtextStartY + subtextLines.length * 42 + 44);
  const bulletsSvg = bullets
    .map((bullet, idx) => {
      const y = bulletsStartY + idx * 126;
      const lines = wrapTextLines(bullet, 46, 2);
      const textEls = lines
        .map(
          (l, lineIdx) =>
            `<text x="150" y="${y + 42 + lineIdx * 34}" fill="${palette.textPrimary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="27" font-weight="500">${escapeXml(l)}</text>`
        )
        .join('\n');

      return `
        <rect x="90" y="${y}" width="1020" height="104" rx="16" fill="${palette.surface}" stroke="${palette.border}" stroke-width="2" />
        <circle cx="122" cy="${y + 52}" r="9" fill="${palette.accent}" />
        ${textEls}
      `;
    })
    .join('\n');

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <rect width="1200" height="1200" fill="${palette.bg}" />
      <rect x="90" y="88" width="140" height="8" rx="4" fill="${palette.accent}" />
      <text x="90" y="160" fill="${palette.accent}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="26" font-weight="700" letter-spacing="1.5">${escapeXml(
        (card.eyebrow || brandName).toUpperCase()
      )}</text>
      ${headlineSvg}
      ${subtextSvg}
      ${bulletsSvg}
      <line x1="90" y1="1080" x2="1110" y2="1080" stroke="${palette.border}" stroke-width="2" />
      <text x="90" y="1136" fill="${palette.textPrimary}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="26" font-weight="700">${escapeXml(
        brandName
      )}</text>
      <text x="1110" y="1136" text-anchor="end" fill="${palette.accent}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="24" font-weight="600">${escapeXml(
        card.footerTag || '#LinkedIn'
      )}</text>
    </svg>
  `.trim();

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 1200 },
  });
  return resvg.render().asPng();
}
