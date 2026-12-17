export function buildBlogDraftPrompt({ brandName, keyword, audience, angle }) {
  return `You are drafting a blog post for ${brandName}, an AI tool built by Hawkative Solutions that helps people plan, write, and schedule LinkedIn posts.
Target keyword: ${keyword}
Audience: ${audience}
Angle: ${angle}

Rules:
- Start immediately with a 2-sentence direct answer to the main question.
- Use H2 headings phrased as practical questions people ask; answer each heading in its first sentence.
- Write 1,200 to 1,800 words of authentic, practical guidance.
- Do not invent statistics, studies, quotes, or customer stories. Where real data would help later, write [DATA NEEDED: short note].
- Keep the tone plain, clear, and practical. Avoid hype words ("revolutionize", "game-changer", "unlock", "skyrocket").
- Include natural places for internal links to /features, /how-it-works, /linkedin-safety, /pricing, and /tools/linkedin-hook-generator.
- End with a 4-question FAQ in JSON matching [{"q": "...", "a": "..."}].

Return the Markdown article first, followed by the FAQ JSON in a fenced \`\`\`json code block.`;
}

export function buildPublicHooksPrompt({ topic, audience, tone }) {
  return `Generate 10 distinct, scroll-stopping LinkedIn post opening hooks for the topic below.

Topic: ${topic}
Audience: ${audience || 'Founders, engineers, consultants, and B2B professionals'}
Tone: ${tone || 'Authentic, practical, conversational, zero hype'}

Strict rules:
- Each hook should be 1 to 2 short lines (ready to appear above LinkedIn's "see more" fold).
- Vary the hook styles across the 10 options: contrarian lesson, specific observation, question, mistake breakdown, step-by-step workflow, candid realization.
- Never fabricate statistics, revenue figures, fake client case studies, or clickbait ("You won't believe...").
- Return valid JSON only matching: {"hooks": ["hook 1", ..., "hook 10"]}.`;
}
