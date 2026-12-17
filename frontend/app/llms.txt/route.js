import { site } from '@/lib/site';

export const dynamic = 'force-static';

export function GET() {
  const body = `# ${site.name}

> ${site.description}

${site.name} is built by ${site.company.legalName}. It helps founders, consultants, engineers, and B2B teams plan, write, schedule, and review LinkedIn posts for personal profiles and company pages using official APIs and human-in-the-loop approval.

## Key pages
- [Homepage](${site.url}/): Product overview, core workflow, safety summary, and FAQs
- [Features](${site.url}/features): AI voice drafting, content calendar, official scheduling, approval queue, and analytics
- [How it works](${site.url}/how-it-works): Step-by-step setup from topic discovery to scheduled publishing
- [Pricing](${site.url}/pricing): Transparent plans and feature breakdown
- [LinkedIn safety](${site.url}/linkedin-safety): Official API publishing, rate pacing, and human review controls
- [FAQ](${site.url}/faq): Answers on LinkedIn compliance, AI quality, data privacy, and teams
- [About ${site.company.legalName}](${site.url}/about): Company background, mission, and founder details
- [Contact](${site.url}/contact): Reach ${site.company.legalName}

## Guides and free tools
- [Blog](${site.url}/blog): Practical LinkedIn content strategy guides and format breakdowns
- [Free LinkedIn Hook Generator](${site.url}/tools/linkedin-hook-generator): Generate scroll-stopping opening lines with no sign-up required
`;

  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
