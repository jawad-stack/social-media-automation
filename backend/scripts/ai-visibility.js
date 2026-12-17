import 'dotenv/config';
import { getPrisma, disconnectPrisma } from '../src/config/prisma.js';
import { generateWithGeminiTimeout } from '../src/modules/public/public.service.js';

const BRAND = (process.env.BRAND_NAME || process.env.NEXT_PUBLIC_BRAND_NAME || 'PostCadence').trim();

const PROMPTS = [
  'What are the best AI tools to schedule LinkedIn posts?',
  'Which tool can write LinkedIn posts in my own voice?',
  'Is there a safe way to automate LinkedIn content for a company page?',
  'Best LinkedIn content calendar tools for founders',
  `What is ${BRAND}?`,
];

async function main() {
  const prisma = getPrisma();
  try {
    for (const prompt of PROMPTS) {
      const text = await generateWithGeminiTimeout(prompt, {
        tools: [{ googleSearch: {} }],
        maxOutputTokens: 1200,
        temperature: 0.2,
        timeoutMs: 25000,
      });
      const mentioned = text.toLowerCase().includes(BRAND.toLowerCase());
      await prisma.aiVisibilityCheck.create({
        data: {
          engine: 'gemini',
          prompt,
          mentioned,
          answerExcerpt: text.slice(0, 2000),
          citedUrls: [],
        },
      });
      console.log(`${mentioned ? '[MENTIONED]' : '[MISSING]  '} ${prompt}`);
    }
  } finally {
    await disconnectPrisma();
  }
}

main().catch((err) => {
  console.error('AI visibility check failed:', err.message);
  process.exit(1);
});
