/** Fills the emulators with clearly synthetic people, artists and events, through the public API. Never run against a real project. */
import { call, createUser, day, grant, makeArtist, ok, PASSWORD, reset, station, type TestUser } from './helpers';

type Ink = [number, number][][];
/** Smooth looping pen strokes, so each synthetic artist has a different hand. */
function hand(seed: number, letters: number): Ink {
  let s = seed;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const w = 480 / letters;
  const main: [number, number][] = [];
  let x = 50;
  for (let i = 0; i < letters; i++) {
    const h = i === 0 ? 85 : 22 + r() * 55,
      lean = 0.15 + r() * 0.3,
      y = 140 - r() * 12;
    for (let k = 0; k < 22; k++) {
      const t = (k / 22) * Math.PI * 2;
      main.push([
        Math.round(x + (k / 22) * w + Math.sin(t) * w * 0.45 + (1 - Math.cos(t)) * h * lean * 0.5),
        Math.round(y - ((1 - Math.cos(t)) * h) / 2 + Math.sin(t * 2) * 5),
      ]);
    }
    x += w;
  }
  const under: [number, number][] = Array.from({ length: 30 }, (_, i) => [
    90 + i * 13,
    Math.round(186 - Math.sin(i / 9) * 16 - i * 0.5),
  ]);
  return [main, under].map((st) =>
    st.map(([a, b]) => [Math.min(599, Math.max(1, a)), Math.min(238, Math.max(2, b))] as [number, number]),
  );
}
const card = (
  artistName: string,
  concertName: string,
  venue: string,
  city: string,
  date: string,
  category: string,
  memory: object = {},
  x: object = {},
) => ({
  artistName,
  concertName,
  tour: '',
  venue,
  city,
  country: 'Testland',
  date,
  category,
  favourite: false,
  visibility: 'connections',
  memory: {
    favouriteMoment: '',
    favouriteSong: '',
    experience: '',
    friends: [],
    interactions: '',
    notes: '',
    photoIds: [],
    ...memory,
  },
  ...x,
});
const open = {
  profileVisibility: 'public',
  messagesFrom: 'requests',
  discoverable: true,
  matchOnConcerts: true,
  matchOnHumour: true,
  matchOnPersonality: true,
  notify: { autographs: true, social: true, events: true },
  consent: { marketing: false, analytics: false, ai: false },
};

export async function seed() {
  await reset();
  const admin = await createUser('fixture_admin', { displayName: 'Robin Ade' });
  await grant(admin, 'super_admin');
  await ok(admin, 'POST', '/staff/automations/install');
  await ok(admin, 'POST', '/staff/calendar/install');
  const [o1, o2, o3] = [
    await createUser('ondine_m', { displayName: 'Ondine Marrow' }),
    await createUser('kestreltin', { displayName: 'Kestrel Obi' }),
    await createUser('saltwick9', { displayName: 'Saltwick Nine' }),
  ];
  const a1 = await makeArtist(o1, admin, 'Ondine Marrow', 'ondine-marrow'),
    a2 = await makeArtist(o2, admin, 'Kestrel & Tin', 'kestrel-and-tin'),
    a3 = await makeArtist(o3, admin, 'Saltwick Nine', 'saltwick-nine');
  await ok(o1, 'PUT', `/studio/${a1}/profile`, {
    bio: 'Synthetic act for the Same Set test environment. Slow-burning soul, two drummers, no backing tracks.',
    genres: ['Alternative R&B', 'Soul'],
    links: ['https://example.com/ondine'],
    discography: [
      { title: 'Low Lamps', year: 2024, link: '' },
      { title: 'Paper Tide', year: 2026, link: '' },
    ],
    photoId: null,
    galleryIds: [],
  });

  const fans: Record<string, TestUser> = {};
  for (const [h, n] of [
    ['amara_t', 'Amara Tembo'],
    ['jonas_w', 'Jonas Wirth'],
    ['priya_k', 'Priya Kale'],
    ['tomasz_b', 'Tomasz Bell'],
    ['lena_o', 'Lena Oduya'],
    ['kofi_s', 'Kofi Sands'],
  ] as const)
    fans[h] = await createUser(h, { displayName: n });
  const {
    amara_t: amara,
    jonas_w: jonas,
    priya_k: priya,
    tomasz_b: tom,
    lena_o: lena,
    kofi_s: kofi,
  } = fans as Record<string, TestUser> as {
    [k in 'amara_t' | 'jonas_w' | 'priya_k' | 'tomasz_b' | 'lena_o' | 'kofi_s']: TestUser;
  };
  const like = {
    favouriteArtists: ['Ondine Marrow', 'Kestrel & Tin', 'Saltwick Nine'],
    favouriteSongs: ['Paper Tide', 'Nine Stops'],
    genres: ['Alternative R&B', 'Soul', 'Indie'],
    humour: ['Sarcasm', 'Wordplay'],
    personality: { spot: 5, sing: 5, plan: 2 },
  };
  const P = async (u: TestUser, n: string, x: object) => {
    const q = await call(u, 'PUT', '/me/profile', {
      handle: u.handle,
      displayName: n,
      bio: '',
      city: '',
      photoId: null,
      favouriteArtists: [],
      favouriteSongs: [],
      genres: [],
      humour: [],
      personality: {},
      ...x,
    });
    if (q.status >= 300) throw new Error(`${n}: ${JSON.stringify(q.body)}`);
    await ok(u, 'PUT', '/me/settings', open);
  };
  await P(amara, 'Amara Tembo', { ...like, bio: 'Front left, always. I keep the setlists.', city: 'Testville' });
  await P(jonas, 'Jonas Wirth', {
    ...like,
    favouriteArtists: ['Ondine Marrow', 'Saltwick Nine'],
    bio: 'Bass player, early arriver.',
  });
  await P(priya, 'Priya Kale', {
    ...like,
    favouriteArtists: ['Kestrel & Tin', 'Ondine Marrow'],
    favouriteSongs: ['Nine Stops'],
    genres: ['Indie', 'Soul'],
    humour: ['Sarcasm'],
  });
  await P(tom, 'Tomasz Bell', { favouriteArtists: ['Saltwick Nine'], genres: ['Indie'], humour: ['Wordplay'] });
  await P(lena, 'Lena Oduya', { favouriteArtists: ['Ondine Marrow'], genres: ['Soul'] });
  await P(kofi, 'Kofi Sands', { favouriteArtists: ['Kestrel & Tin'], genres: ['Alternative R&B'] });

  const s1 = await station(o1, a1, {
    title: 'Paper Tide: opening night',
    tour: 'Paper Tide Tour',
    venue: 'The Lantern Room',
    city: 'Testville',
    edition: 'Opening night',
    limit: 200,
    remote: true,
  });
  const s2 = await station(o2, a2, {
    title: 'Tin Roof Sessions',
    venue: 'Brickworks',
    city: 'Mockford',
    edition: 'Tin Roof first fifty',
    limit: 50,
  });
  const sign = async (fan: TestUser, by: TestUser, aid: string, sid: string, ink: Ink) => {
    const { qr } = await ok(by, 'GET', `/studio/${aid}/sessions/${sid}`);
    const j = await ok(fan, 'POST', `/sign/${sid}/join`, { token: qr.token });
    return ok(by, 'POST', `/studio/${aid}/requests/${j.id}/issue`, { signature: ink, code: j.code });
  };
  const ondine = hand(4217, 6),
    tin = hand(90211, 5);
  const sig = await sign(amara, o1, a1, s1.sessionId, ondine);
  await sign(jonas, o1, a1, s1.sessionId, ondine);
  await sign(priya, o1, a1, s1.sessionId, ondine);
  await sign(amara, o2, a2, s2.sessionId, tin);
  await sign(kofi, o2, a2, s2.sessionId, tin);
  const { qr } = await ok(o1, 'GET', `/studio/${a1}/sessions/${s1.sessionId}`);
  for (const f of [lena, tom]) await ok(f, 'POST', `/sign/${s1.sessionId}/join`, { token: qr.token });

  for (const e of [
    {
      title: 'Paper Tide: harbour date',
      tour: 'Paper Tide Tour',
      venueName: 'Harbour Hall',
      city: 'Mockford',
      date: day(24),
    },
    {
      title: 'Paper Tide: late show',
      tour: 'Paper Tide Tour',
      venueName: 'The Lantern Room',
      city: 'Testville',
      date: day(41),
    },
  ])
    await ok(o1, 'POST', `/studio/${a1}/events`, { ...e, country: 'Testland' });
  await ok(o3, 'POST', `/studio/${a3}/events`, {
    title: 'Nine Stops Festival',
    kind: 'festival',
    venueName: 'North Field',
    city: 'Sampleton',
    country: 'Testland',
    date: day(66),
  });
  const ev = await ok(admin, 'POST', '/staff/r/events', {
    title: 'Basement Tapes Night',
    artistName: 'The Placeholder Quartet',
    city: 'Testville',
    country: 'Testland',
    venueName: 'Cellar 12',
    date: day(12),
    source: 'community',
    status: 'published',
    kind: 'concert',
  });
  void ev;

  const wallet = (await ok(amara, 'GET', '/wallet')) as any[];
  const first = wallet.find((c) => c.artistName === 'Ondine Marrow');
  await ok(amara, 'PUT', `/wallet/${first.id}`, {
    ...card(
      first.artistName,
      first.concertName,
      first.venue,
      first.city,
      first.date,
      'Paper Tide Tour',
      {
        favouriteMoment: 'Both drummers stopped and the whole room kept the beat going.',
        favouriteSong: 'Paper Tide',
        experience:
          'We got there at four and ended up first at the rail. She opened with the quiet one, which nobody expected.',
        friends: ['Jonas', 'Priya'],
      },
      { favourite: true, visibility: 'public', eventId: first.eventId, country: first.country, tour: first.tour },
    ),
  });
  for (const c of [
    card(
      'Saltwick Nine',
      'Nine Stops live',
      'Old Tram Depot',
      'Sampleton',
      '2026-09-19',
      'Festivals',
      { favouriteSong: 'Nine Stops', favouriteMoment: 'The tram bell solo.' },
      { favourite: true },
    ),
    card('Kestrel & Tin', 'Copper Evening', 'Brickworks', 'Mockford', '2026-05-02', 'Concert', {
      favouriteSong: 'Weathervane',
    }),
    card('Ondine Marrow', 'Low Lamps tour', 'Small Hours Club', 'Testville', '2025-11-14', 'Concert', {
      favouriteMoment: 'She sat on the edge of the stage for the last two songs.',
    }),
    card('Saltwick Nine', 'Depot Christmas', 'Old Tram Depot', 'Sampleton', '2025-12-20', 'Festivals'),
    card(
      'The Placeholder Quartet',
      'Basement Tapes',
      'Cellar 12',
      'Testville',
      '2024-03-08',
      'With Dad',
      { favouriteMoment: 'Dad knew every word.' },
      { favourite: true, visibility: 'private' },
    ),
    card('Kestrel & Tin', 'First ever headline', 'The Annex', 'Mockford', '2023-10-27', 'Concert'),
  ])
    await ok(amara, 'POST', '/wallet', c);
  for (const u of [jonas, priya])
    await ok(
      u,
      'POST',
      '/wallet',
      card('Saltwick Nine', 'Nine Stops live', 'Old Tram Depot', 'Sampleton', '2026-09-19', 'Festivals', {
        favouriteSong: 'Nine Stops',
      }),
    );

  for (const [a, b, yes] of [
    [amara, jonas, true],
    [priya, amara, false],
    [amara, kofi, true],
    [jonas, priya, true],
  ] as const) {
    await ok(a, 'POST', `/connections/${b.uid}`);
    if (yes) await ok(b, 'POST', `/connections/${a.uid}/accept`);
  }
  for (const [f, t, body] of [
    [jonas, amara, 'Still thinking about that drum break.'],
    [amara, jonas, 'The whole room keeping time. I have goosebumps again.'],
    [jonas, amara, 'Harbour Hall next month? I can be at the rail by four.'],
    [amara, jonas, 'Four? Amateur. Three thirty.'],
  ] as const)
    await ok(f, 'POST', `/messages/${t.uid}`, { body });
  for (const u of [amara, jonas, priya, kofi]) for (const a of [a1, a2]) await ok(u, 'POST', `/follow/${a}`);
  await ok(o1, 'POST', '/posts', {
    artistId: a1,
    body: 'Harbour Hall is next. Signing table opens an hour before doors, by the merch stand.',
  });
  const p = await ok(jonas, 'POST', '/posts', { body: 'Counted it: eleven minutes of encore. Worth the night bus.' });
  await ok(amara, 'POST', `/posts/${p.id}/react`);
  await ok(amara, 'POST', `/posts/${p.id}/comments`, { body: 'Eleven and a half if you count the false ending.' });
  await ok(amara, 'POST', '/posts', { body: 'Two autographs, one setlist, no voice left.', cardId: first.id });
  const com = await ok(amara, 'POST', '/communities', {
    name: 'Testville front row',
    about: 'People who would rather queue than sit.',
    guidelines: 'Be kind. No tickets above face value.',
  });
  for (const u of [jonas, priya]) await ok(u, 'POST', `/communities/${com.id}/join`);
  await ok(priya, 'POST', '/posts', { communityId: com.id, body: 'Who is going to the Cellar 12 night?' });

  for (const c of [
    {
      name: 'The Lantern Room',
      kind: 'venue',
      stage: 'active',
      organisation: 'Lantern Group (synthetic)',
      assignee: 'fixture_admin',
    },
    { name: 'Brickworks', kind: 'venue', stage: 'in_discussion' },
    { name: 'Saltwick Nine management', kind: 'artist', stage: 'onboarding' },
    { name: 'Mockford Promotions', kind: 'promoter', stage: 'contacted' },
  ])
    await ok(admin, 'POST', '/staff/r/crm', c);
  for (const c of [
    {
      title: 'Three ways to remember a concert',
      slug: 'remember-a-concert',
      type: 'blog',
      status: 'published',
      summary: 'Small habits that keep a night from fading.',
      body: '## Write one line before you sleep\n\nNot a review. One line: the moment you would tell a friend about first.\n\n## Keep the song, not the setlist\n\nYou can look up a setlist. Only you know which song got you.\n\n## Name who was there\n\nYears later, the people are what you forget first.',
    },
    {
      title: 'How signing tables work',
      slug: 'how-signing-tables-work',
      type: 'editorial',
      status: 'in_review',
      summary: 'What happens between the scan and the signature.',
      body: 'Draft.',
    },
  ])
    await ok(admin, 'POST', '/staff/r/content', c);
  for (const c of [
    {
      name: 'Founding artists',
      status: 'in_review',
      objective: 'Invite the first artists to run a signing table.',
      audience: 'Independent artists',
      channels: ['Email', 'LinkedIn'],
      startDate: '2027-01-11',
      endDate: '2027-02-26',
    },
    {
      name: 'Fill your wallet',
      status: 'draft',
      objective: 'Help new members add past concerts.',
      audience: 'New fans',
      channels: ['Instagram'],
      startDate: '2027-03-01',
      endDate: '2027-03-28',
    },
  ])
    await ok(admin, 'POST', '/staff/r/campaigns', c);
  const applicant = await createUser('wren_h', { displayName: 'Wren Halloway' });
  await ok(applicant, 'POST', '/artists/apply', {
    name: 'Halloway Static',
    slug: 'halloway-static',
    bio: 'Synthetic two-piece used to show the review queue.',
    genres: ['Indie'],
    links: ['https://example.com/halloway'],
    evidence: 'Synthetic evidence: a post naming the handle wren_h on the linked site.',
    contactEmail: applicant.email,
  });
  await ok(lena, 'POST', '/reports', {
    targetType: 'post',
    targetId: p.id,
    reason: 'spam',
    details: 'Synthetic report for the review queue.',
  });
  await ok(tom, 'POST', '/tickets', {
    subject: 'My signing code expired',
    category: 'autograph',
    body: 'The page said the code was out of date after I switched apps.',
  });
  return {
    admin,
    o1,
    o2,
    amara,
    jonas,
    priya,
    tom,
    lena,
    a1,
    a2,
    s1,
    s2,
    walletCardId: first.id as string,
    autographId: (sig.autographId ?? sig.id) as string,
  };
}
if (process.argv[1]?.endsWith('fixtures.ts')) {
  const s = await seed();
  console.log(
    `Synthetic data ready. Sign in as ${s.amara.email} (fan), ${s.o1.email} (artist) or ${s.admin.email} (staff). Password for all: ${PASSWORD}`,
  );
}
