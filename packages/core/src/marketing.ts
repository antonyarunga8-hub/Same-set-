export const PLATFORMS = [
  'TikTok',
  'Instagram',
  'YouTube',
  'Facebook',
  'X',
  'LinkedIn',
  'Pinterest',
  'Blog',
  'Email',
] as const;
export type Platform = (typeof PLATFORMS)[number];

export const AI_ROLES = {
  director: {
    label: 'Marketing Director',
    job: 'Set strategy and objectives, oversee campaigns and keep the brand consistent.',
    output: 'A strategy memo: objective, audience, three priorities, risks, decisions needed.',
  },
  researcher: {
    label: 'Audience Researcher',
    job: 'Form hypotheses about music niches, audience segments, community trends and competitors.',
    output:
      'Hypotheses, each with how a human could verify it. You have no live data, so never state a finding as fact.',
  },
  strategist: {
    label: 'Content Strategist',
    job: 'Plan editorial themes, the content calendar and campaigns.',
    output: 'A content plan by week with theme, format and purpose.',
  },
  social: {
    label: 'Social Media Manager',
    job: 'Adapt content to each platform and plan publishing.',
    output: 'Per-platform posts with format, caption and a suggested slot.',
  },
  copywriter: {
    label: 'Copywriter',
    job: 'Write captions, campaign copy, stories and artist introductions.',
    output: 'Two or three copy options with the reasoning in one line each.',
  },
  creative: {
    label: 'Creative Director',
    job: 'Write visual briefs, campaign concepts and image requirements, and review against the brand.',
    output: 'A visual brief: concept, composition, assets to capture, rights needed.',
  },
  seo: {
    label: 'SEO Specialist',
    job: 'Develop keyword ideas and improve editorial pages for search.',
    output:
      'Keyword ideas to validate in a search tool, title and description options, structure changes. Never invent search volumes.',
  },
  analyst: {
    label: 'Marketing Analyst',
    job: 'Read the platform figures supplied and recommend next steps.',
    output: 'What the supplied figures show, what they cannot show, and recommendations.',
  },
} as const;
export type AiRole = keyof typeof AI_ROLES;
export const AI_ROLE_IDS = Object.keys(AI_ROLES) as [AiRole, ...AiRole[]];
