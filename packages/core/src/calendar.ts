import { PLATFORMS, type Platform } from './marketing';

const MONTHS = [
  { campaign: 'Meet Same Set', pillar: 'Brand awareness', audience: 'Regular concert-goers, 18 to 35' },
  {
    campaign: 'Find your people',
    pillar: 'Music connections',
    audience: 'Fans who go to shows alone or want concert friends',
  },
  {
    campaign: 'Artists on Same Set',
    pillar: 'Artist partnerships',
    audience: 'Independent artists, managers and promoters',
  },
  {
    campaign: 'Keep the night',
    pillar: 'Collectibles and memories',
    audience: 'Fans with years of concerts behind them',
  },
  { campaign: 'Bring your crew', pillar: 'Community growth', audience: 'Current members and their friends' },
  { campaign: 'The next set', pillar: 'Retention and expansion', audience: 'Members, artists and partners' },
];
/** [topic, hook, story, call to action, visual] */
type Week = [string, string, string, string, string];
const WEEKS: Week[] = [
  [
    'Introducing Same Set',
    'Your music. Your people. Your history.',
    'Every concert you have been to made you a little more yourself. Same Set gives those nights one home.',
    'Create your wallet',
    'Empty stage to full crowd, then the wallet opening',
  ],
  [
    'The concert wallet, explained',
    'Where do your concerts live right now?',
    'Screenshots, a drawer of stubs, a playlist. The wallet turns each show into a card with the artist, venue, date and your own memory.',
    'Add your first concert',
    'A drawer of ticket stubs beside the wallet on a phone',
  ],
  [
    'How a digital autograph works',
    'Signed for you. Provably.',
    'The artist draws it, the record is sealed with a cryptographic signature, and anyone can check it from a QR code.',
    'See how verification works',
    'Screen recording: signing, delivery, QR scan',
  ],
  [
    'Four kinds of autograph record',
    'Not every autograph is the same, and we say so.',
    'Artist-authenticated, representative-issued, fan-uploaded and unverified are always labelled differently.',
    'Read the authenticity guide',
    'Four cards side by side with their labels',
  ],
  [
    'Why we are building for music',
    'The best seat is next to someone who knows every word.',
    'A founder note on why fans and artists deserve something calmer than another feed.',
    'Read the story',
    'Founder portrait in a real venue, shot with permission',
  ],
  [
    'Meet your music twin',
    'Someone has your exact top five.',
    'Matching compares only what you choose to share and always shows why you matched.',
    'Turn on matching',
    'Two profiles sliding together with shared artists highlighted',
  ],
  [
    'Shared taste, shown plainly',
    'No mystery score.',
    'You see the artists, genres and concerts you have in common, and nothing you did not both share.',
    'See your matches',
    'Close crop of a match explanation',
  ],
  [
    'Does your humour match?',
    'Sarcasm people, find each other.',
    'Pick the humour you enjoy and meet people who will laugh at the same bit between songs.',
    'Choose your humour',
    'Poll-style cards for each humour type',
  ],
  [
    'Concert buddies',
    'Going alone does not have to mean standing alone.',
    'Find someone going to the same show, connect first, and meet in public. Same Set never shows live location.',
    'Find a concert buddy',
    'Friends meeting outside a venue, with releases signed',
  ],
  [
    'Artists: claim your profile',
    'Your fans are already saving your shows.',
    'How verification works, what evidence we ask for and what the studio unlocks.',
    'Apply for verification',
    'Walkthrough of the application form',
  ],
  [
    'Inside the Autograph Studio',
    'Sign a hundred without a hundred pens.',
    'Editions, limits, a rotating QR at the table and a queue you control.',
    'See the studio',
    'Signing station on a tablet at a merch table',
  ],
  [
    'Artist conversation: after the show',
    'What do you remember from the stage?',
    'An interview format with a verified partner artist. Publish only once the artist has approved the final cut.',
    'Listen to the conversation',
    'Two chairs, a stage in the background',
  ],
  [
    'For promoters and venues',
    'Give the night a second life.',
    'What a partner event looks like, from verified listing to memories after the encore.',
    'Talk to partnerships',
    'Load-in, doors, show and the day after',
  ],
  [
    'Build your wallet back in time',
    'What was your first concert?',
    'Add old shows from memory. They are marked as self-reported, and they still count as yours.',
    'Add your first ever show',
    'Old stubs and photos laid out by year',
  ],
  [
    'The story behind a card',
    'One card, one night.',
    'A member tells the story behind a favourite card, shared with their written permission.',
    'Share your card',
    'A single card filling the frame',
  ],
  [
    'Photographing a concert kindly',
    'Three photos, then put it away.',
    'Practical tips for a better picture and a better view for whoever is behind you.',
    'Add photos to a memory',
    'Crowd-level stage lights, no identifiable faces',
  ],
  [
    'Artist milestones',
    'A tour is a lot of nights.',
    'How an artist can mark a milestone with a limited edition for the fans who were there.',
    'Plan an edition',
    'Edition card with its number',
  ],
  [
    'Your life in concerts',
    'Scroll your own history.',
    'The timeline puts every show in order, with the song you remember.',
    'Open your timeline',
    'Slow scroll through a timeline',
  ],
  [
    'Invite your concert crew',
    'You know exactly who to send this to.',
    'Bring the friends who were there and compare memories of the same night.',
    'Invite a friend',
    'Group chat energy, four friends and one setlist',
  ],
  [
    'Same night, two memories',
    'You remember the song. They remember the rain.',
    'Members pair their memories of one concert, with permission from both.',
    'Tell us yours',
    'Split screen of two memory entries',
  ],
  [
    'The one-song challenge',
    'One song. One concert. Go.',
    'Name the song that is better live and the night that proved it.',
    'Post your answer',
    'Bold type on stage-light colour',
  ],
  [
    'Creators and communities',
    'Start the room you wanted to be in.',
    'How communities work, and how moderators keep them kind.',
    'Join a community',
    'Community page with its guidelines',
  ],
  [
    'An artist story',
    'What changed after the signing table went digital?',
    'A case study with a partner artist using only figures they have approved.',
    'Read the case study',
    'Artist at the signing table, licensed photo',
  ],
  [
    'Get more from your wallet',
    'Five things you may have missed.',
    'Collections, favourites, QR verification, downloads and privacy controls.',
    'Try one today',
    'Five quick screen captures',
  ],
  [
    'What is new, and what is next',
    'You asked. Here is what we did.',
    'A plain changelog of features that shipped, and the ones that have not yet.',
    'Read the changelog',
    'Setlist-style feature list',
  ],
  [
    'Six months of Same Set',
    'Thank you for the nights.',
    'A look back using only real platform totals on the day of publishing, and the plan for next quarter.',
    'See the recap',
    'Poster built from real totals, filled in at publishing time',
  ],
];

const CHANNEL: Record<
  Platform,
  {
    day: number;
    format: string;
    owner: string;
    kpi: string;
    assets: string;
    caption: (w: Week) => string;
    tags: number;
  }
> = {
  Blog: {
    day: 0,
    format: 'Article, 600 to 900 words',
    owner: 'SEO Specialist',
    kpi: 'Organic visits',
    assets: 'Header image 1600x900, alt text, two inline images',
    tags: 0,
    caption: ([t, h, s, c]) => `${t}\n\n${h} ${s}\n\n${c}.`,
  },
  TikTok: {
    day: 1,
    format: 'Vertical video, 20 to 30 s',
    owner: 'Social Media Manager',
    kpi: 'Average watch time',
    assets: '9:16 video, burned-in captions, licensed audio',
    tags: 3,
    caption: ([, h, , c]) => `${h} ${c} at the link in bio.`,
  },
  Instagram: {
    day: 2,
    format: 'Carousel, 5 slides',
    owner: 'Creative Director',
    kpi: 'Saves',
    assets: 'Five 1080x1350 frames, alt text per frame',
    tags: 4,
    caption: ([, h, s, c]) => `${h}\n\n${s}\n\n${c}: link in bio.`,
  },
  X: {
    day: 2,
    format: 'Short post with image',
    owner: 'Copywriter',
    kpi: 'Replies',
    assets: 'One 1600x900 image, alt text',
    tags: 1,
    caption: ([, h, , c]) => `${h}\n\n${c}:`,
  },
  LinkedIn: {
    day: 3,
    format: 'Text post with document',
    owner: 'Marketing Director',
    kpi: 'Partner enquiries',
    assets: 'Three-page PDF or one image',
    tags: 2,
    caption: ([t, , s, c]) =>
      `${t}.\n\n${s}\n\nIf you work with artists, venues or promoters, we would like to hear from you. ${c}.`,
  },
  Facebook: {
    day: 3,
    format: 'Post with album or video',
    owner: 'Social Media Manager',
    kpi: 'Comments',
    assets: 'Three images or the 30 s cut in 4:5',
    tags: 1,
    caption: ([, h, s, c]) => `${h} ${s} Tell us about yours in the comments. ${c}.`,
  },
  YouTube: {
    day: 4,
    format: 'Short plus 3 min explainer',
    owner: 'Content Strategist',
    kpi: 'Viewer retention at 30 s',
    assets: '16:9 master, 9:16 short, thumbnail, subtitles',
    tags: 2,
    caption: ([t, h, s, c]) => `${t} | Same Set\n\n${h} ${s}\n\n${c}: link below.`,
  },
  Pinterest: {
    day: 5,
    format: 'Vertical pin',
    owner: 'Creative Director',
    kpi: 'Outbound clicks',
    assets: '1000x1500 pin, keyword title',
    tags: 2,
    caption: ([t, , s]) => `${t}. ${s}`,
  },
  Email: {
    day: 6,
    format: 'Newsletter, one story',
    owner: 'Copywriter',
    kpi: 'Click rate',
    assets: '600 px header, plain-text version, unsubscribe link',
    tags: 0,
    caption: ([t, h, s, c]) => `Subject: ${t}\nPreview: ${h}\n\n${s}\n\n[${c}]`,
  },
};
const TAGS = ['#SameSet', '#LiveMusic', '#ConcertMemories', '#MusicCommunity'];

export interface CalendarEntry {
  id: string;
  date: string;
  week: number;
  campaign: string;
  platform: Platform;
  audience: string;
  pillar: string;
  topic: string;
  format: string;
  caption: string;
  hashtags: string[];
  brief: string;
  assets: string;
  cta: string;
  owner: string;
  approval: 'pending';
  publishing: 'planned';
  kpis: string;
  target: null;
  actual: null;
  resultSource: '';
}
/** 26 weeks from Friday 1 January 2027, nine channels a week. Results stay empty until a person records them. */
export function buildCalendar(start = '2027-01-01'): CalendarEntry[] {
  const t0 = Date.parse(`${start}T00:00:00Z`);
  return WEEKS.flatMap((w, i) =>
    PLATFORMS.map((platform) => {
      const c = CHANNEL[platform];
      // The last newsletter would land on 1 July; keep the plan inside June.
      const date = new Date(t0 + Math.min(i * 7 + c.day, 180) * 864e5).toISOString().slice(0, 10);
      const m = MONTHS[[5, 9, 13, 18, 22, 26].findIndex((end) => i < end)]!;
      return {
        id: `w${String(i + 1).padStart(2, '0')}-${platform.toLowerCase()}`,
        date,
        week: i + 1,
        campaign: m.campaign,
        platform,
        audience: m.audience,
        pillar: m.pillar,
        topic: w[0],
        format: c.format,
        caption: c.caption(w),
        hashtags: TAGS.slice(0, c.tags),
        brief: `${w[4]}. Dark stage palette, electric blue as the only bright light. Use real product captures and licensed photography only.`,
        assets: c.assets,
        cta: w[3],
        owner: `${c.owner} (AI-assisted), approved by Marketing Manager`,
        approval: 'pending' as const,
        publishing: 'planned' as const,
        kpis: c.kpi,
        target: null,
        actual: null,
        resultSource: '' as const,
      };
    }),
  ).sort((a, b) => a.date.localeCompare(b.date));
}
export function toIcs(rows: { id: string; date: string; platform: string; topic: string; caption: string }[]): string {
  const esc = (t: string) => t.replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
  const fold = (l: string) => l.match(/.{1,70}/gu)?.join('\r\n ') ?? l;
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Same Set//Marketing Calendar//EN',
    ...rows.flatMap((r) => [
      'BEGIN:VEVENT',
      `UID:${r.id}@same-set`,
      `DTSTAMP:${r.date.replace(/-/g, '')}T000000Z`,
      `DTSTART;VALUE=DATE:${r.date.replace(/-/g, '')}`,
      `SUMMARY:${esc(`${r.platform}: ${r.topic}`)}`,
      `DESCRIPTION:${esc(r.caption)}`,
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n');
}
