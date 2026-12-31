import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { getPrisma, disconnectPrisma } from '../src/config/prisma.js';
import { DEFAULT_AUTHOR, SEED_BLOG_POSTS, SEED_COMPARISONS } from './seoSeedData.js';

async function seed() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || 'Jawad Iqbal';

  if (!email || !password) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be set before running seed');
  }

  const prisma = getPrisma();
  const passwordHash = await bcrypt.hash(password, 12);

  const user = await prisma.user.upsert({
    where: { email },
    update: { name },
    create: {
      email,
      name,
      passwordHash,
    },
  });

  // Ensure default SocialAccount placeholders exist for Personal & Organization
  let personalAccount = await prisma.socialAccount.findFirst({
    where: { userId: user.id, platform: 'LINKEDIN', accountType: 'PERSONAL' },
  });

  if (!personalAccount) {
    personalAccount = await prisma.socialAccount.create({
      data: {
        userId: user.id,
        platform: 'LINKEDIN',
        accountType: 'PERSONAL',
        accountName: `${name} (Personal LinkedIn)`,
        connectionStatus: 'DISCONNECTED',
        publishingEnabled: false,
        capabilityReason: 'OAuth connection not configured yet',
      },
    });
  }

  let orgAccount = await prisma.socialAccount.findFirst({
    where: { userId: user.id, platform: 'LINKEDIN', accountType: 'ORGANIZATION' },
  });

  if (!orgAccount) {
    orgAccount = await prisma.socialAccount.create({
      data: {
        userId: user.id,
        platform: 'LINKEDIN',
        accountType: 'ORGANIZATION',
        accountName: 'Hawkative Solutions',
        connectionStatus: 'DISCONNECTED',
        publishingEnabled: false,
        capabilityReason: 'Manual publishing mode until Community Management API approval',
      },
    });
  }

  await prisma.brand.upsert({
    where: { slug: 'personal-linkedin' },
    update: {
      defaultAccountId: personalAccount.id,
    },
    create: {
      userId: user.id,
      defaultAccountId: personalAccount.id,
      slug: 'personal-linkedin',
      name: 'Personal LinkedIn',
      description: 'Senior Software Engineer | Full-Stack Developer | AI Enthusiast',
      brandType: 'PERSONAL',
      toneOfVoice:
        'Authentic, conversational, practical, thought-provoking, professional but not overly corporate. Avoid generic motivational fluff and fabricated personal stories.',
      targetAudience:
        'Software engineers, full-stack developers, AI builders, engineering managers, and tech founders',
      contentPillars: [
        'Full-Stack & Backend Architecture',
        'Generative AI & Agentic Systems',
        'Engineering Career & Industry Insights',
        'Real-World Lessons Learned',
      ],
      topics: [
        'Software engineering',
        'React.js and Next.js',
        'Node.js and backend architecture',
        'Generative AI',
        'LangChain and LangGraph',
        'AI agents and automation',
        'Software engineering career growth',
        'Job security and career uncertainty',
        'Technology industry insights',
        'Real-world engineering lessons',
      ],
      languagePreferences: 'English primarily; Urdu or bilingual only when explicitly requested',
      hashtags: ['#SoftwareEngineering', '#NextJS', '#NodeJS', '#GenerativeAI', '#AIAgents'],
      postingDays: [1, 3, 5, 6],
      postingTime: '09:00',
      timezone: 'Asia/Karachi',
      postsPerWeek: 4,
      isActive: true,
    },
  });

  await prisma.brand.upsert({
    where: { slug: 'hawkative-solutions' },
    update: {
      defaultAccountId: orgAccount.id,
    },
    create: {
      userId: user.id,
      defaultAccountId: orgAccount.id,
      slug: 'hawkative-solutions',
      name: 'Hawkative Solutions',
      description:
        'Technology solutions provider helping businesses establish and improve their digital presence.',
      brandType: 'COMPANY',
      toneOfVoice:
        'Professional, customer-focused, clear and persuasive, focused on real business problems and practical solutions. Never invent customers, testimonials, case studies, or metrics. Include natural CTAs.',
      targetAudience:
        'Small and medium business owners, school administrators, operations managers, and growing companies seeking digital transformation',
      contentPillars: [
        'Web & Custom Software Solutions',
        'Business & Attendance Automation',
        'AI-Powered Productivity',
        'School Management & Digital Transformation',
      ],
      topics: [
        'Website development',
        'Custom software',
        'Business automation',
        'AI-powered solutions',
        'School management systems',
        'Attendance automation',
        'Digital transformation',
        'Small business technology',
        'Web applications',
        'Business productivity',
      ],
      languagePreferences: 'English',
      hashtags: [
        '#HawkativeSolutions',
        '#BusinessAutomation',
        '#CustomSoftware',
        '#DigitalTransformation',
        '#WebDevelopment',
      ],
      postingDays: [2, 4, 6],
      postingTime: '09:00',
      timezone: 'Asia/Karachi',
      postsPerWeek: 3,
      isActive: true,
    },
  });

  const author = await prisma.author.upsert({
    where: { slug: DEFAULT_AUTHOR.slug },
    update: {
      name: DEFAULT_AUTHOR.name,
      bio: DEFAULT_AUTHOR.bio,
      linkedinUrl: DEFAULT_AUTHOR.linkedinUrl,
    },
    create: DEFAULT_AUTHOR,
  });

  for (const post of SEED_BLOG_POSTS) {
    const postData = {
      slug: post.slug,
      title: post.title,
      description: post.description,
      bodyMd: post.bodyMd,
      faq: post.faq,
      primaryKeyword: post.primaryKeyword,
      publishedAt: post.publishedAt,
      reviewedBy: post.reviewedBy,
      aiAssisted: post.aiAssisted,
    };
    await prisma.blogPost.upsert({
      where: { slug: post.slug },
      update: {
        ...postData,
        authorId: author.id,
        status: 'published',
      },
      create: {
        ...postData,
        authorId: author.id,
        status: 'published',
      },
    });
  }

  for (const comparison of SEED_COMPARISONS) {
    await prisma.comparisonPage.upsert({
      where: { slug: comparison.slug },
      update: {
        competitor: comparison.competitor,
        title: comparison.title,
        description: comparison.description,
        bodyMd: comparison.bodyMd,
        status: 'published',
      },
      create: {
        ...comparison,
        status: 'published',
      },
    });
  }

  console.log(
    `Seeded owner account, 2 default brands, ${SEED_BLOG_POSTS.length} blog posts, and ${SEED_COMPARISONS.length} comparisons.`
  );
}

seed()
  .catch((error) => {
    console.error('Seed failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectPrisma();
  });
