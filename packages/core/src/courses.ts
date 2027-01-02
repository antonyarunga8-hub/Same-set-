import type { Checkpoint, Course, Question } from './academy';

/**
 * Starter curriculum. It was drafted with AI help and installs as "Under review": no learner can open a course until a person
 * who did not write it has checked it against its sources. Dates are when each page was last opened for this purpose.
 */
const ON = '2027-01-02';
type Src = Course['sources'][number];
const src = (id: string, title: string, issuer: string, url: string, published = '', applies = ''): Src => ({
  id,
  title,
  issuer,
  url,
  published,
  checkedOn: ON,
  applies,
});
const S = {
  learning: src('ableton-learning', 'Learning Music', 'Ableton', 'https://learningmusic.ableton.com/'),
  warp: src(
    'live-warping',
    'Live manual: Audio Clips, Tempo, and Warping',
    'Ableton',
    'https://www.ableton.com/en/manual/audio-clips-tempo-and-warping/',
    '',
    'Ableton Live 12',
  ),
  mixing: src(
    'live-mixing',
    'Live manual: Mixing',
    'Ableton',
    'https://www.ableton.com/en/manual/mixing/',
    '',
    'Ableton Live 12',
  ),
  audio: src(
    'live-audio',
    'Live manual: Audio Fact Sheet',
    'Ableton',
    'https://www.ableton.com/en/manual/audio-fact-sheet/',
    '',
    'Ableton Live 12',
  ),
  camelot: src(
    'camelot',
    'Interactive Camelot Wheel',
    'Mixed In Key',
    'https://www.mixedinkey.com/camelot-wheel/',
    '8 October 2026',
  ),
  harmonic: src(
    'harmonic',
    'Harmonic Mixing Guide',
    'Mixed In Key',
    'https://mixedinkey.com/harmonic-mixing-guide/',
    'September 2024',
  ),
  who: src(
    'who-hearing',
    'Deafness and hearing loss',
    'World Health Organization',
    'https://www.who.int/news-room/fact-sheets/detail/deafness-and-hearing-loss',
    '3 March 2026',
  ),
  voice: src(
    'nidcd-voice',
    'Taking Care of Your Voice',
    'NIDCD, US National Institutes of Health',
    'https://www.nidcd.nih.gov/health/taking-care-your-voice',
    '11 June 2025',
  ),
  loud: src(
    'spotify-loudness',
    'Loudness normalization on Spotify',
    'Spotify',
    'https://support.spotify.com/us/artists/article/loudness-normalization/',
  ),
  ebu: src(
    'ebu-r128',
    'R 128: Loudness normalisation',
    'European Broadcasting Union',
    'https://tech.ebu.ch/publications/r128',
    'Version 5.0, 21 November 2023',
    'Broadcast',
  ),
  omt: src('omt', 'Open Music Theory', 'Hybrid Pedagogy Publishing', 'https://openmusictheory.github.io/'),
  wipo: src(
    'wipo',
    'Copyright',
    'World Intellectual Property Organization',
    'https://www.wipo.int/en/web/copyright',
    '',
    'International',
  ),
  kecobo: src('kecobo', 'Kenya Copyright Board', 'KECOBO', 'https://copyright.go.ke/', '', 'Kenya'),
  isrc: src('isrc', 'International Standard Recording Code', 'IFPI', 'https://isrc.ifpi.org/'),
  cisac: src(
    'cisac',
    'CISAC',
    'International Confederation of Societies of Authors and Composers',
    'https://www.cisac.org/',
  ),
  cc: src(
    'cc-by',
    'Creative Commons Attribution 4.0',
    'Creative Commons',
    'https://creativecommons.org/licenses/by/4.0/',
    'Version 4.0',
  ),
  webaudio: src(
    'webaudio',
    'Web Audio API',
    'MDN Web Docs',
    'https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API',
  ),
};
type L = Course['lessons'][number];
const l = (
  id: string,
  module: string,
  title: string,
  minutes: number,
  objectives: string[],
  sources: string[],
  body: string,
  practice: string,
  studio = false,
): L => ({ id, module, title, minutes, objectives, sources, body: body.trim(), practice, studio });
/** The right answer is written first. Options are shuffled for every learner. */
const q = (id: string, objective: string, level: number, prompt: string, options: string[], why: string): Question => ({
  kind: 'choice',
  id,
  objective,
  level,
  prompt,
  options,
  answer: 0,
  why,
});
const n = (
  id: string,
  objective: string,
  level: number,
  calc: Extract<Question, { kind: 'calc' }>['calc'],
): Question => ({ kind: 'calc', id, objective, level, calc });
const quiz = (title: string, objectives: string[], passPercent = 75): Checkpoint => ({
  kind: 'quiz',
  id: 'quiz',
  title,
  objectives,
  passPercent,
  instructions:
    'Take your time. You see the answers and the reasons after you hand it in. If you do not pass, your next try uses different questions on the same skills.',
});
const work = (
  title: string,
  evidence: 'audio' | 'video' | 'project' | 'text',
  objectives: string[],
  instructions: string,
  briefs: string[],
  criteria: [string, string, string][],
  need: number,
): Checkpoint => ({
  kind: 'practical',
  id: 'work',
  title,
  evidence,
  objectives,
  instructions,
  briefs,
  criteria: criteria.map(([id, objective, text]) => ({ id, objective, text })),
  need,
});
const o = (x: Record<string, string>) => Object.entries(x).map(([id, text]) => ({ id, text }));

const djFoundations: Course = {
  slug: 'dj-foundations',
  title: 'DJ foundations',
  pathway: 'dj',
  level: 'beginner',
  order: 1,
  access: 'free',
  region: '',
  prerequisites: [],
  summary: 'Count beats and phrases, match tempo by ear and by number, and blend two tracks cleanly.',
  objectives: o({
    counting: 'Count beats, bars and phrases and say where a phrase starts',
    tempo: 'Work out and set the tempo change that matches two tracks',
    gain: 'Set levels so the mix is clear and never clips',
    blend: 'Blend two tracks with the beats and phrases lined up',
    hearing: 'Protect your hearing while you practise',
  }),
  sources: [S.learning, S.warp, S.mixing, S.who],
  lessons: [
    l(
      'beats-and-phrases',
      'Hearing structure',
      'Beats, bars and phrases',
      20,
      ['counting'],
      ['ableton-learning'],
      `
Tap your foot to a dance track. Each tap is a **beat**. In most club music four beats make a **bar**, and you count "one, two, three, four".

Bars group into **phrases**. In house, techno, amapiano and much hip-hop, something changes every 8, 16 or 32 bars: a bass line enters, drums drop out, a vocal begins. Sixteen beats (four bars) is the smallest phrase worth counting, and 32 beats is very common.

Why it matters: when two tracks change at the same moment, a mix sounds planned. When they change at different moments, it sounds like an accident, even if the beats match.

**How to find the "one".** Listen for the heaviest change: a cymbal crash, a new sound, or the bass coming back. That beat is nearly always beat one of a phrase.

This describes common dance music. Plenty of music, including a lot of benga and 6/8 styles, groups beats differently. Count what you hear, not what a rule says.`,
      'Open Harbour Lights in the DJ Studio. Count 16-beat phrases out loud and press a hot cue each time something changes. Then check your cues against the beat grid.',
      true,
    ),
    l(
      'tempo',
      'Matching tempo',
      'Tempo and the pitch slider',
      25,
      ['tempo'],
      ['live-warping'],
      `
**BPM** is beats per minute. At 120 BPM a beat lasts 60 / 120 = 0.5 seconds.

To match a track to the one playing, change its speed by this percentage:

(target BPM - your BPM) / your BPM x 100

Example: yours is 120, the other is 123. (123 - 120) / 120 x 100 = +2.5%.

On turntables, and in the Same Set studio, speed and pitch move together. Six percent faster is about one semitone higher. Some software can hold the pitch steady instead by stretching the audio, often called key lock or master tempo. That is useful, but large changes can sound rough.

Two tracks at the same BPM can still be out of time. Matching tempo stops them **drifting**. Lining up the beats, called **phase**, is a second step: start on the beat, then nudge.`,
      'Load Harbour Lights (122) on A and Night Bus (124) on B. Work out the percentage for B on paper, set it by hand with Sync off, then look at the tempo readout.',
      true,
    ),
    l(
      'levels',
      'Clean sound',
      'Gain, EQ and headroom',
      20,
      ['gain'],
      ['live-mixing'],
      `
Every stage of a mixer can be too loud. Digital sound has a hard ceiling at **0 dBFS**. Anything above it is cut off, and that is **clipping**: a harsh crackle you cannot remove later.

Work in this order:

1. Put the channel fader at its normal position and the EQ knobs in the middle.
2. Use **gain** to bring the loudest part of each track to the same place on the meter, with space left above it.
3. Use the **fader** to perform, and EQ to make room.

Two tracks together are louder than one. Two basslines together are also muddy. The usual answer is to turn the low EQ down on one track while the other carries the bass, then swap them at a phrase.

If the red light comes on, turn **down** the gains. Turning down your speakers hides the problem but the recording keeps it.`,
      'Play two tracks together at full low EQ, then cut the low on one. Record ten seconds of each and listen back to the difference.',
      true,
    ),
    l(
      'first-blend',
      'The blend',
      'Your first clean blend',
      30,
      ['blend', 'counting'],
      ['ableton-learning', 'live-mixing'],
      `
A simple blend has five steps.

1. **Prepare.** Set a cue on beat one of the new track. Match the tempo.
2. **Listen.** Use the headphone cue to hear the new track before the room does.
3. **Start on the phrase.** When the playing track reaches beat one of a phrase, start the new one.
4. **Correct.** If you hear a double kick, one track is ahead. Nudge the new one and listen again.
5. **Swap.** Bring up the fader, swap the bass at the next phrase, then take the old track out.

The studio measures how far apart the beats are in milliseconds. Under about 20 ms usually sounds like one drum. Above 50 ms most people hear two.

Those figures are guides. Trust your ears first, then use the number to check yourself.`,
      'Do the same blend five times. After each one read the practice review and write down one thing to change.',
      true,
    ),
    l(
      'hearing',
      'Looking after yourself',
      'Keep your hearing',
      10,
      ['hearing'],
      ['who-hearing'],
      `
Hearing damage from loud sound is usually permanent. The World Health Organization estimates that over one billion young adults are at risk of avoidable hearing loss from unsafe listening.

Both **loudness** and **time** matter. Louder means less safe time.

Good habits:

- Turn headphones down before you put them on.
- Take quiet breaks.
- Use earplugs made for music near loud speakers. They lower the level evenly, so you can still hear the mix.
- If your ears ring or sound seems dull after a session, it was too loud.

This is general information, not medical advice. If ringing or dullness stays, see a doctor or hearing specialist.`,
      'Set your studio master level to the quietest volume at which you can still beatmatch. Write it down and start there next time.',
    ),
  ],
  questions: [
    n('len', 'counting', 1, 'phrase_seconds'),
    q(
      'one',
      'counting',
      2,
      'You hear a crash cymbal and the bass returns. What is that beat most likely to be?',
      ['The first beat of a phrase', 'The last beat of a bar', 'A random accent', 'The point to stop the track'],
      'Big changes usually land on beat one of a phrase.',
    ),
    q(
      'four',
      'counting',
      2,
      'How many bars are in a 32-beat phrase when each bar has four beats?',
      ['8', '4', '16', '32'],
      '32 / 4 = 8 bars.',
    ),
    q(
      'sixeight',
      'counting',
      2,
      'A song does not seem to fit a count of four. What should you do?',
      [
        'Count what you hear and find its own grouping',
        'Force a count of four onto it',
        'Speed it up until it fits',
        'Skip counting',
      ],
      'Not all music groups beats in fours.',
    ),
    n('pct', 'tempo', 1, 'tempo_shift'),
    n('sec', 'tempo', 2, 'beat_seconds'),
    q(
      'clip',
      'gain',
      1,
      'The master meter turns red while two tracks play. What should you change first?',
      ['Lower the channel gains', 'Lower your speakers', 'Raise the high EQ', 'Move the crossfader quickly'],
      'Clipping happens inside the mixer, so it must be fixed there.',
    ),
    q(
      'bass',
      'gain',
      1,
      'Two basslines together sound muddy. What is the usual fix?',
      ['Cut the low EQ on one of the tracks', 'Raise both lows', 'Add reverb', 'Raise the master level'],
      'One track should carry the bass at a time.',
    ),
    q(
      'ceiling',
      'gain',
      1,
      'What happens to digital sound above 0 dBFS?',
      ['It is cut off and distorts', 'It becomes warmer', 'It is saved for later', 'Nothing until 6 dBFS'],
      '0 dBFS is the highest value a digital signal can hold.',
    ),
    q(
      'double',
      'blend',
      1,
      'The tempos match but you hear a double kick. What is wrong?',
      [
        'The beats are out of phase, so nudge one track',
        'The keys clash',
        'The gain is too low',
        'The tempo must be doubled',
      ],
      'Same tempo stops drift. Phase still has to be lined up.',
    ),
    q(
      'start',
      'blend',
      1,
      'When should you start the new track?',
      [
        'On the first beat of a phrase',
        'As soon as it is loaded',
        'In the middle of a vocal',
        'Only when the old track ends',
      ],
      'Starting on a phrase makes later changes line up.',
    ),
    q(
      'swap',
      'blend',
      1,
      'What is a bass swap?',
      [
        'Lowering one track’s bass as you raise the other’s',
        'Changing the bass player',
        'Playing both basses louder',
        'Muting the highs on both',
      ],
      'It hands the low end from one track to the other.',
    ),
    q(
      'ring',
      'hearing',
      1,
      'Your ears ring after practising. What does it tell you?',
      [
        'It was too loud for too long',
        'Your headphones are broken',
        'Your ears are getting stronger',
        'The track was out of key',
      ],
      'Ringing is a warning sign.',
    ),
    q(
      'risk',
      'hearing',
      1,
      'Which two things together decide how risky loud sound is?',
      [
        'How loud it is and how long it lasts',
        'Its genre and tempo',
        'Its key and its length',
        'The price of the speakers and the room',
      ],
      'Louder sound is safe for less time.',
    ),
    q(
      'plugs',
      'hearing',
      1,
      'Why are earplugs made for music better for DJs than foam ones?',
      [
        'They lower the level more evenly, so the mix stays clear',
        'They make music louder',
        'They remove the bass',
        'They block all sound',
      ],
      'An even reduction lets you judge the mix.',
    ),
  ],
  checkpoints: [
    quiz('Foundations check', ['counting', 'tempo', 'gain', 'blend', 'hearing']),
    work(
      'A two-track blend',
      'audio',
      ['blend', 'gain', 'counting'],
      'Record your mix in the DJ Studio. Use tracks from the library or music you made. In the notes, say what you would improve.',
      [
        'Blend from a house track into another house track. Keep both audible for at least 16 bars and swap the bass once.',
        'Blend between two tracks whose tempos are at least 2 BPM apart. Keep both audible for at least 16 bars without using Sync.',
        'Blend using only EQ and channel faders, with the crossfader left in the middle, for at least 16 bars.',
      ],
      [
        ['time', 'blend', 'The beats stay together through the blend'],
        ['phrase', 'counting', 'The new track starts on a phrase'],
        ['level', 'gain', 'The level is steady and never clips'],
        ['reflect', 'blend', 'The notes name a real strength and a real weakness'],
      ],
      3,
    ),
  ],
};
const djIntermediate: Course = {
  slug: 'dj-harmonic-mixing',
  title: 'Harmonic mixing and set building',
  pathway: 'dj',
  level: 'intermediate',
  order: 2,
  access: 'free',
  region: '',
  prerequisites: ['dj-foundations'],
  summary: 'Use keys, EQ, filters, loops and energy to build a set that goes somewhere.',
  objectives: o({
    keys: 'Choose tracks that fit in key, and know when to break the rule',
    eq: 'Shape a blend with EQ and filters',
    loops: 'Use loops and hot cues to fix or extend a phrase',
    set: 'Plan the energy of a set for a room and a time',
  }),
  sources: [S.camelot, S.harmonic, S.mixing, S.warp, S.omt],
  lessons: [
    l(
      'camelot',
      'Keys',
      'The Camelot wheel',
      25,
      ['keys'],
      ['camelot', 'harmonic', 'omt'],
      `
Every track with melody sits in a **key**. Two tracks in related keys share most of their notes, so they usually blend without clashing.

The **Camelot wheel** turns keys into numbers. A means minor and B means major. Each step round the wheel is a fifth. From **8A** (A minor) the usual moves are:

- **8A**: the same key
- **7A or 9A**: one step either way
- **8B**: the relative major, which has the same notes

Numbers wrap round: from 12 the next is 1.

Limits to remember. Key detection software makes mistakes, and often confuses a key with its neighbour. Some tracks change key, and drum tracks barely have one. Changing speed without key lock also moves the key: about one semitone for each 6%.

The wheel is a tool, not a law. A clash can be exactly the surprise a set needs.`,
      'Load any two library tracks. Read both Camelot codes, predict whether they fit, then listen with the drums filtered out.',
      true,
    ),
    l(
      'eq-filters',
      'Shaping',
      'EQ and filters',
      20,
      ['eq'],
      ['live-mixing'],
      `
A three-band EQ splits sound into low, mid and high. A **filter** removes everything above or below a point and can sweep.

Think about what each track needs to be heard:

- **Low**: kick and bass. Share it with nobody.
- **Mid**: voices, chords, most instruments. Two vocals at once rarely work.
- **High**: hats and air. Two sets of hats can sound busy and thin.

Cutting is usually better than boosting. A boost adds level and can clip, while a cut makes room.

A high-pass filter (bass removed) is a smooth way to take a track out. A low-pass filter (treble removed) makes a track sound far away, which is useful before a drop. Return the filter to the middle before the next blend.`,
      'Do one blend using only the low EQ, one using only filters, and one using both. Record all three and choose the best.',
      true,
    ),
    l(
      'loops-cues',
      'Control',
      'Loops and hot cues',
      20,
      ['loops'],
      ['live-warping'],
      `
A **loop** repeats a section. A **hot cue** jumps to a saved point.

Useful jobs for a loop:

- Hold a drum intro while you wait for the right phrase.
- Extend an outro that is too short.
- Build tension by halving the length: 8 beats, 4, 2, 1, then release.

Loop lengths that match the music are powers of two: 1, 2, 4, 8, 16. A loop that starts off the beat will push the whole mix out of phase, so set it on the grid.

Use hot cues for places you will need under pressure: first beat, first vocal, breakdown, drop, and a safe place to leave. The same colour or number for the same job on every track saves thinking time.`,
      'Loop 8 beats of an intro, blend in over it, then release the loop on a phrase.',
      true,
    ),
    l(
      'energy',
      'Sets',
      'Planning energy',
      25,
      ['set'],
      ['harmonic'],
      `
A set is a journey, not a list of favourites. Before you choose tracks, answer three questions: who is in the room, what time is it, and who plays before and after you?

An opening set leaves room to grow. A peak set can push. A closing set can bring people home.

Ways to change energy:

- **Tempo**: small steps of 1 or 2 BPM are hard to notice.
- **Density**: more layers feel bigger than more volume.
- **Key**: moving to a brighter key can feel like a lift.
- **Silence**: a breakdown makes the next drop larger.

Prepare more than you need, in small groups of three or four tracks that work together. Then watch the room and choose between groups. Planning every transition leaves no space to respond.`,
      'Write a 45-minute opening set for a room you know. Mark the energy of each track from 1 to 5 and explain two choices.',
    ),
  ],
  questions: [
    n('move', 'keys', 2, 'camelot_move'),
    q(
      'rel',
      'keys',
      1,
      'What do 8A and 8B share?',
      ['The same notes, one minor and one major', 'The same tempo', 'The same tonic note', 'Nothing'],
      'They are relative keys.',
    ),
    q(
      'wrap',
      'keys',
      1,
      'Which code is one step above 12A?',
      ['1A', '13A', '11A', '12B'],
      'The wheel wraps from 12 to 1.',
    ),
    q(
      'detect',
      'keys',
      1,
      'Your software says two tracks fit, but they clash. What should you trust?',
      ['Your ears, because key detection can be wrong', 'The software', 'The track titles', 'The BPM'],
      'Detected keys are estimates.',
    ),
    q(
      'boost',
      'eq',
      1,
      'Why is cutting EQ usually safer than boosting?',
      ['A boost adds level and can clip', 'A cut is louder', 'Boosting changes the tempo', 'Cuts cannot be heard'],
      'Cuts make room without adding level.',
    ),
    q(
      'hp',
      'eq',
      1,
      'What does a high-pass filter remove?',
      ['Low frequencies', 'High frequencies', 'Vocals only', 'Reverb'],
      'It lets the highs pass.',
    ),
    q(
      'voc',
      'eq',
      1,
      'Two singers are heard at once in your blend. Which band is the main problem?',
      ['Mid', 'Low', 'The master level', 'None, it always works'],
      'Voices sit mostly in the mids.',
    ),
    q(
      'pow',
      'loops',
      1,
      'Which loop length fits most four-beat dance music?',
      ['8 beats', '5 beats', '7 beats', '11 beats'],
      'Powers of two line up with bars.',
    ),
    q(
      'off',
      'loops',
      1,
      'What happens if a loop starts slightly off the grid?',
      ['The track drifts out of phase with the other', 'The key changes', 'It sounds louder', 'Nothing'],
      'Each repeat carries the error.',
    ),
    q(
      'ext',
      'loops',
      1,
      'An outro is too short for your blend. What is the simplest fix?',
      ['Loop the last clean phrase', 'Turn up the gain', 'Change the key', 'Stop the music'],
      'A loop extends the section you need.',
    ),
    q(
      'open',
      'set',
      1,
      'You are first on, in a room that is filling up. What is the best aim?',
      [
        'Set a mood and leave room to grow',
        'Play the biggest tracks first',
        'Play as loud as possible',
        'Change genre on every track',
      ],
      'Opening sets leave space for what follows.',
    ),
    q(
      'bpm',
      'set',
      1,
      'How can you raise the tempo without people noticing?',
      [
        'In small steps over several tracks',
        'In one jump of 20 BPM',
        'Only by stopping the music',
        'It cannot be done',
      ],
      'Small changes are hard to notice.',
    ),
    q(
      'groups',
      'set',
      1,
      'Why prepare small groups of tracks instead of one fixed list?',
      ['You can respond to the room', 'It uses less storage', 'It avoids licensing', 'It is louder'],
      'Groups give tested blends and freedom.',
    ),
  ],
  checkpoints: [
    quiz('Harmonic mixing check', ['keys', 'eq', 'loops', 'set']),
    work(
      'A 15-minute set',
      'audio',
      ['keys', 'eq', 'set', 'loops'],
      'Record it in one take. List your tracks with their keys and say why you put them in that order.',
      [
        'Record a warm-up set that rises slowly in energy.',
        'Record a set that drops in the middle and builds again.',
        'Record a set that moves between two genres.',
      ],
      [
        ['key', 'keys', 'Blends fit in key, or the clash is clearly chosen'],
        ['eq', 'eq', 'EQ or filters keep each blend clear'],
        ['loop', 'loops', 'A loop or hot cue is used for a reason'],
        ['arc', 'set', 'The energy follows the plan in the notes'],
      ],
      3,
    ),
  ],
};
const djAdvanced: Course = {
  slug: 'dj-performance',
  title: 'Performance and professional practice',
  pathway: 'dj',
  level: 'advanced',
  order: 3,
  access: 'free',
  region: '',
  prerequisites: ['dj-harmonic-mixing'],
  summary: 'Record a set you can send, recover from mistakes, and work well with venues.',
  objectives: o({
    recover: 'Recover from common failures without stopping the music',
    record: 'Record and prepare a mix others can judge fairly',
    critique: 'Review a performance using evidence',
    work: 'Agree the practical details of a booking',
  }),
  sources: [S.mixing, S.loud, S.wipo, S.kecobo, S.audio],
  lessons: [
    l(
      'recovery',
      'On the night',
      'When it goes wrong',
      20,
      ['recover'],
      ['live-mixing'],
      `
Every DJ loses a beat, loads the wrong track or meets a broken cable. What people remember is how long it lasted.

Have a plan for each:

- **Beats drift apart**: lower the bass on one track at once, fix it in headphones, or cut to the better track on the next phrase.
- **Wrong track is playing**: commit for one phrase, then mix out.
- **Player stops**: start the other deck from a saved cue. Keep one always loaded.
- **Distortion**: check gains from the start of the chain to the end.

Before you play, bring music in two places, know where the master volume is, and arrive in time to hear the room.

Practise failures on purpose. A recovery you have rehearsed is calm.`,
      'Ask someone to stop one deck at a random moment. Practise restoring the music in under four seconds.',
      true,
    ),
    l(
      'recording',
      'Showing your work',
      'A mix you can send',
      25,
      ['record'],
      ['spotify-loudness', 'live-audio'],
      `
A demo is heard by busy people. Make the first minute count and keep it close to the kind of slot you want.

Technical checks:

- Leave headroom while recording, so nothing clips.
- Keep an uncompressed copy such as WAV. Make smaller copies from that one, not from each other.
- Listen through once on headphones and once on a phone.

Loudness: many services turn music up or down to a common level. Spotify says it aims for about -14 LUFS. Making a mix extremely loud can therefore gain nothing and cost clarity.

Rights: a mix contains other people's recordings. Owning a track does not include permission to publish it in a mix. Use services that have licences for mixes, and check their rules for your country.`,
      'Export a ten-minute mix. Listen on three devices and write what changed on each.',
      true,
    ),
    l(
      'critique',
      'Improving',
      'Reviewing a performance',
      20,
      ['critique'],
      ['live-mixing'],
      `
"It was good" does not help anyone improve. Useful feedback has three parts: **what happened**, **when**, and **what effect it had**.

Weak: "The transition was messy."

Useful: "At 6:10 both basslines played for eight bars, so the kick lost its punch."

Listen twice. First without stopping, as a dancer would. Then with a notebook, writing times.

Separate three things:

- **Facts**: the beats were apart, the level clipped.
- **Choices**: the order of tracks, the length of a blend.
- **Taste**: you would have played something else.

Fix facts first. Discuss choices. Leave taste alone.`,
      'Review one of your own recorded sets. Write five notes with times, each labelled fact, choice or taste.',
    ),
    l(
      'bookings',
      'Working',
      'Agreeing a booking',
      20,
      ['work'],
      ['wipo', 'kecobo'],
      `
Most disputes come from things nobody wrote down. Before you accept, agree in writing:

- date, set times, and who you play before and after
- fee, deposit, when the rest is paid, and how
- equipment supplied, and what you bring
- travel, food and safety getting home
- what happens if either side cancels
- whether the set is recorded, and who may publish it

Playing recorded music in public normally needs a licence. Usually the venue or organiser arranges it, but ask. In Kenya, the Kenya Copyright Board (KECOBO) licenses the collecting organisations, and which ones are licensed changes, so check its website for the current list.

This is general education. For a contract that matters, ask a lawyer.`,
      'Write a one-page booking message that covers every point above. Ask a friend to find what is missing.',
    ),
  ],
  questions: [
    q(
      'drift',
      'recover',
      1,
      'The beats drift apart in front of a crowd. What is the best first move?',
      [
        'Cut the bass on one track while you fix it',
        'Stop both decks',
        'Turn everything up',
        'Apologise on the microphone',
      ],
      'Removing one bass hides most of the clash.',
    ),
    q(
      'deadair',
      'recover',
      1,
      'Why keep the second deck loaded and cued at all times?',
      [
        'To restart the music at once if a player stops',
        'To save battery',
        'To raise the tempo',
        'To improve key detection',
      ],
      'It is your fastest way back from silence.',
    ),
    q(
      'chain',
      'recover',
      1,
      'The sound is distorted. Where do you look first?',
      ['The gain at the start of the chain', 'The lights', 'The track title', 'The crossfader curve'],
      'Distortion added early cannot be removed later.',
    ),
    n('size', 'record', 2, 'wav_size'),
    q(
      'loud',
      'record',
      1,
      'Why might an extremely loud master not sound louder on a streaming service?',
      [
        'The service adjusts music towards a common level',
        'Streaming removes bass',
        'Loud files are refused',
        'Phones cannot play loud files',
      ],
      'Loudness normalisation turns it down.',
    ),
    q(
      'copy',
      'record',
      1,
      'Which file should you keep as your master copy?',
      ['The uncompressed recording', 'The smallest MP3', 'A screen recording', 'A copy of a copy'],
      'Compressed copies lose detail each time.',
    ),
    q(
      'own',
      'record',
      1,
      'You bought a track. May you publish it inside a mix?',
      [
        'Not automatically. Publishing needs its own permission or a licensed service',
        'Yes, always',
        'Yes, if you credit it',
        'Yes, if it is under 30 seconds',
      ],
      'Buying a copy does not transfer the right to publish.',
    ),
    q(
      'useful',
      'critique',
      1,
      'Which note is most useful?',
      [
        'At 4:20 the new track entered two bars early, so the vocal overlapped',
        'The mix was bad',
        'I prefer techno',
        'Nice work',
      ],
      'It says what, when and with what effect.',
    ),
    q(
      'taste',
      'critique',
      1,
      '"I would have played something else" is an example of what?',
      ['Taste', 'Fact', 'A technical fault', 'A measurement'],
      'It is not something to fix.',
    ),
    q(
      'first',
      'critique',
      1,
      'Why listen once without stopping?',
      ['To hear it the way the audience does', 'To save time', 'To check the file size', 'To find the key'],
      'Detail matters less than the whole at first.',
    ),
    q(
      'write',
      'work',
      1,
      'Why agree booking details in writing?',
      [
        'So both sides have the same record',
        'It is always required by law',
        'It raises the fee',
        'It replaces a licence',
      ],
      'Written terms prevent most disputes.',
    ),
    q(
      'lic',
      'work',
      1,
      'Who normally arranges the public performance licence for a club night?',
      ['The venue or organiser, but you should ask', 'The audience', 'The streaming service', 'Nobody needs one'],
      'Responsibility varies, so confirm it.',
    ),
    q(
      'cmo',
      'work',
      1,
      'Where should you check which collecting organisations are licensed in Kenya today?',
      ['The Kenya Copyright Board', 'A fan page', 'An old flyer', 'The venue’s bar staff'],
      'KECOBO licenses them, and the list changes.',
    ),
  ],
  checkpoints: [
    quiz('Professional practice check', ['recover', 'record', 'critique', 'work']),
    work(
      'A recorded performance',
      'audio',
      ['record', 'critique', 'recover'],
      'Record 20 to 30 minutes in one take, without editing. Add a review of your own set with at least five timed notes.',
      ['Play for a small bar at 9 pm.', 'Play the hour before a headline act.', 'Play the last set of the night.'],
      [
        ['fit', 'record', 'The set suits the slot in the brief'],
        ['tech', 'record', 'The recording is clean from start to end'],
        ['notes', 'critique', 'The timed notes match what is heard'],
        ['calm', 'recover', 'Any mistake is recovered without losing the music'],
      ],
      3,
    ),
  ],
};
const production: Course = {
  slug: 'production-first-track',
  title: 'Make your first track',
  pathway: 'production',
  level: 'beginner',
  order: 4,
  access: 'free',
  region: '',
  prerequisites: [],
  summary: 'From a drum pattern to a finished, exported track, in any music program.',
  objectives: o({
    rhythm: 'Program a drum pattern with a clear groove',
    harmony: 'Write a chord loop and a bassline in one key',
    arrange: 'Arrange a loop into a track with sections',
    mix: 'Balance a simple mix with level, pan, EQ and effects',
    deliver: 'Export files in the right format',
  }),
  sources: [S.learning, S.omt, S.mixing, S.audio, S.loud, S.ebu, S.cc],
  lessons: [
    l(
      'drums',
      'Groove',
      'Drums that move',
      30,
      ['rhythm'],
      ['ableton-learning'],
      `
Start with one bar split into 16 steps.

- **Kick** on steps 1, 5, 9 and 13 gives a steady "four on the floor".
- **Clap or snare** on 5 and 13.
- **Closed hat** on 3, 7, 11 and 15, between the kicks.

That is a house beat. Now make it feel human:

- **Velocity**: make some hats quieter.
- **Swing**: delay every second sixteenth a little.
- **Space**: remove something. A gap can groove harder than a fill.

Amapiano, gengetone, benga and hip-hop each put weight in different places. Choose one track you love and copy only its drum pattern, step by step. Copying a pattern to learn is how most producers train their ears. Do not copy the recording.`,
      'Make three versions of one drum loop: straight, swung, and with two sounds removed. Keep the best.',
    ),
    l(
      'chords-bass',
      'Notes',
      'Chords and bass',
      35,
      ['harmony'],
      ['ableton-learning', 'omt'],
      `
A minor **key** gives you seven notes. In A minor they are A B C D E F G.

Build a **chord** by taking a note, skipping one, taking the next, skipping one, and taking the next: A C E is A minor.

A loop of four chords is enough for a track. Try Am, F, C, G, two bars each.

For the **bass**, play the lowest note of each chord first. When that works, change the rhythm before you change the notes. Let bass and kick take turns: if they always hit together, lower one or move it.

If a note sounds wrong, move it one step up or down in the scale. Ideas like "sad minor, happy major" are habits of some styles, not rules.`,
      'Write one four-chord loop and three basslines for it: one with long notes, one with short notes, one mostly silent.',
    ),
    l(
      'arrangement',
      'Shape',
      'From loop to track',
      30,
      ['arrange'],
      ['ableton-learning'],
      `
Most unfinished tracks are good loops with nowhere to go.

Copy your full loop across the whole track, then **take things away**:

1. **Intro**: drums only, 16 bars
2. **Groove**: add bass, 16 bars
3. **Break**: remove drums, keep chords, 8 bars
4. **Drop**: everything, 16 bars
5. **Outro**: back to drums, 8 bars

Change something every 8 bars, even something small: a new hat, a filter move, one bar of silence.

If DJs will play it, give them clean drums at each end. If it is a song, get to the voice sooner.

Compare with a reference track. Write down the time of every change you hear, then look at your own.`,
      'Arrange your loop into at least two minutes with five sections. Write the bar number of each change.',
    ),
    l(
      'mixing',
      'Balance',
      'A simple mix',
      35,
      ['mix'],
      ['live-mixing'],
      `
Mixing is mostly **level**. Turn everything down, then bring parts up in order of importance.

Then, and only where it helps:

- **Pan** spreads parts left and right. Keep kick and bass in the centre.
- **EQ** removes what a part does not need. Cut low rumble from hats and voices.
- **Compression** makes loud and quiet moments closer. Too much makes music tired.
- **Reverb** places a sound in a room. **Delay** repeats it. To fit an echo to the tempo: 60,000 / BPM gives one beat in milliseconds.

Check in mono. If something disappears, its left and right sides cancel out.

Work quietly and take breaks. Ears get used to anything after twenty minutes.`,
      'Mix your track using only level and pan. Save it. Then add EQ and effects, and compare at the same loudness.',
    ),
    l(
      'export',
      'Finish',
      'Exporting and delivery',
      20,
      ['deliver'],
      ['live-audio', 'spotify-loudness', 'ebu-r128', 'cc-by'],
      `
Use the right file for the job.

- **WAV, 24-bit**: for mastering, collaborators and your archive.
- **WAV, 16-bit 44.1 kHz**: accepted nearly everywhere.
- **MP3 or AAC**: for sending quickly. Detail is lost and does not come back.

**Loudness** is measured in LUFS. Spotify aims for about -14 LUFS. European broadcasters use -23. These are playback levels, not a target you must master to. Leave true peaks a little under 0.

**Stems** are groups such as drums, bass and vocals, all starting at bar one so they line up.

If you used someone else's samples, keep the licence. A Creative Commons Attribution licence, for example, lets you use and change a work, even commercially, if you credit it, link the licence and say what you changed.`,
      'Export your track as WAV and MP3, plus four stems. Import the stems into a new project and check they line up.',
    ),
  ],
  questions: [
    q(
      'kick',
      'rhythm',
      1,
      'In a 16-step bar, where do the kicks go for "four on the floor"?',
      ['1, 5, 9 and 13', '1, 2, 3 and 4', '3, 7, 11 and 15', '5 and 13 only'],
      'One kick on each beat.',
    ),
    q(
      'swing',
      'rhythm',
      1,
      'What does swing do?',
      ['Delays every second short step', 'Raises the tempo', 'Adds reverb', 'Changes the key'],
      'The uneven spacing creates the feel.',
    ),
    q(
      'vel',
      'rhythm',
      1,
      'What is velocity in a drum pattern?',
      ['How hard each hit is played', 'How fast the song is', 'How long the bar is', 'Where the sound is panned'],
      'Varying it makes a pattern feel played.',
    ),
    q(
      'triad',
      'harmony',
      1,
      'In A minor, which notes make an A minor chord?',
      ['A, C, E', 'A, B, C', 'A, D, G', 'A, C sharp, E'],
      'Take every second note of the scale.',
    ),
    q(
      'root',
      'harmony',
      1,
      'What is a safe first note for a bassline under each chord?',
      ['The lowest note of the chord', 'The highest note of the chord', 'Any black key', 'Always C'],
      'The root makes the harmony clear.',
    ),
    q(
      'turns',
      'harmony',
      1,
      'Kick and bass fight each other. What is a good first try?',
      ['Move or shorten some bass notes', 'Turn both up', 'Add more reverb to the bass', 'Raise the tempo'],
      'Giving each its own space clears the low end.',
    ),
    q(
      'loop',
      'arrange',
      1,
      'What is a quick way to turn a loop into a track?',
      [
        'Copy it across, then remove parts',
        'Play it for five minutes unchanged',
        'Record it louder',
        'Change the key each bar',
      ],
      'Taking away creates sections fast.',
    ),
    q(
      'dj',
      'arrange',
      1,
      'What helps DJs mix your track?',
      ['Clean drums at the start and end', 'A fade in over two minutes', 'No drums at all', 'A spoken intro'],
      'Drums give them something to match.',
    ),
    q(
      'eight',
      'arrange',
      1,
      'How often should something usually change in dance music?',
      ['About every eight bars', 'Every beat', 'Once per track', 'Never'],
      'Small regular changes hold attention.',
    ),
    n('delay', 'mix', 2, 'delay_ms'),
    q(
      'centre',
      'mix',
      1,
      'Where do kick and bass usually sit?',
      ['In the centre', 'Hard left', 'Hard right', 'Kick left, bass right'],
      'Low sound in the centre is solid on any system.',
    ),
    q(
      'mono',
      'mix',
      1,
      'Why check a mix in mono?',
      ['To hear whether any parts cancel out', 'To make it louder', 'To remove vocals', 'To change the format'],
      'Some stereo effects vanish in mono.',
    ),
    q(
      'levelfirst',
      'mix',
      1,
      'What should you set first in a mix?',
      ['The level of each part', 'The reverb', 'The master compressor', 'The file format'],
      'Most of a mix is balance.',
    ),
    n('wav', 'deliver', 2, 'wav_size'),
    q(
      'lossy',
      'deliver',
      1,
      'Why keep a WAV as well as an MP3?',
      [
        'MP3 removes detail that cannot be restored',
        'MP3 files expire',
        'WAV files are smaller',
        'WAV files are always louder',
      ],
      'Make every other format from the full-quality file.',
    ),
    q(
      'stem',
      'deliver',
      1,
      'Why should all stems start at the same point?',
      ['So they line up when imported', 'So they are smaller', 'So they are louder', 'So they can be MP3s'],
      'A shared start keeps them in time.',
    ),
    q(
      'by',
      'deliver',
      1,
      'A sample is under Creative Commons Attribution 4.0. What must you do?',
      ['Credit it, link the licence and note changes', 'Nothing', 'Pay a fee', 'Avoid commercial use'],
      'Those are the licence’s conditions.',
    ),
  ],
  checkpoints: [
    quiz('Production check', ['rhythm', 'harmony', 'arrange', 'mix', 'deliver']),
    work(
      'A finished track',
      'audio',
      ['rhythm', 'arrange', 'mix'],
      'Every sound must be yours or licensed to you. List any samples and their licences in the notes.',
      [
        'Make a two-minute track with at least four sections and no vocal.',
        'Make a two-minute track from no more than five sounds.',
        'Make a two-minute track that starts and ends with drums a DJ can mix.',
      ],
      [
        ['groove', 'rhythm', 'The drums have a clear, steady groove'],
        ['sections', 'arrange', 'There are at least four different sections'],
        ['balance', 'mix', 'The important parts can be heard without clipping'],
        ['rights', 'mix', 'The notes account for every sample'],
      ],
      3,
    ),
  ],
};
const songwriting: Course = {
  slug: 'songwriting',
  title: 'Write a song',
  pathway: 'songwriting',
  level: 'beginner',
  order: 5,
  access: 'free',
  region: '',
  prerequisites: [],
  summary: 'Find an idea, shape a melody and lyric, rewrite it, and agree who wrote what.',
  objectives: o({
    idea: 'State what a song is about in one sentence',
    melody: 'Shape a melody with range, repetition and rhythm',
    lyric: 'Write lyrics with concrete detail and natural stress',
    form: 'Choose a structure that serves the song',
    credit: 'Record who wrote what before release',
  }),
  sources: [S.omt, S.learning, S.wipo, S.cisac],
  lessons: [
    l(
      'idea',
      'Starting',
      'One sentence',
      15,
      ['idea'],
      ['omt'],
      `
Before chords, finish this sentence: "This is a song about someone who..."

If you cannot, you have a mood, not yet a song. That is fine. Keep writing until you can.

Good sentences have a person, a want and a problem: "someone who keeps the porch light on for a brother who is not coming back".

Collect before you need it: overheard lines, street names, the thing you could not say last week. Keep them in one place.

Then set a limit. One verse, one chorus, twenty minutes. A rough whole song teaches you more than a perfect first line.`,
      'Write ten one-sentence song ideas in fifteen minutes. Circle the one you would be nervous to sing.',
    ),
    l(
      'melody',
      'Tune',
      'Shaping melody',
      25,
      ['melody'],
      ['omt', 'ableton-learning'],
      `
Sing before you touch an instrument. Hands repeat habits, and voices find phrases you can breathe.

Three controls:

- **Range**: keep the verse low and narrow so the chorus can climb.
- **Repetition**: say a short idea, say it again, then change the ending.
- **Rhythm**: the same notes with a new rhythm are a new tune.

Most singable melodies move mainly by **step**, with a **leap** where the feeling is strongest. After a leap, stepping back the other way usually feels natural.

Leave rests. A gap lets the listener answer.

Record everything on your phone, including the bad ones.`,
      'Sing five different melodies over the same two chords. Use no more than five notes in each.',
    ),
    l(
      'lyrics',
      'Words',
      'Lyrics people can see',
      25,
      ['lyric'],
      ['omt'],
      `
Show things. "I miss you" is a report. "Your cup is still by the sink" is a picture, and the listener does the missing.

Check the **stress**. Speak the line normally and notice the strong syllables. Put those on strong beats. If the tune forces you to say "to-DAY" as "TO-day", change one of them.

Rhyme is a tool. Near rhymes ("home / alone") often sound more honest than perfect ones. If you chose a word only because it rhymes, the listener can tell.

Write in the language you dream in. Mixing Swahili, Sheng, English or your mother tongue is a strength when each word is there for a reason.`,
      'Take a song idea and write eight lines with no feelings named, only things you could photograph.',
    ),
    l(
      'structure',
      'Shape',
      'Structure and rewriting',
      25,
      ['form'],
      ['ableton-learning', 'omt'],
      `
Common parts:

- **Verse**: same tune, new words. It moves the story.
- **Chorus**: same tune, same words. It says the main thing.
- **Bridge**: a new view, usually once.
- **Hook**: whatever people leave singing.

A strong default is verse, chorus, verse, chorus, bridge, chorus. Not every song needs it. Many traditional and praise songs work by call and response instead.

Then **rewrite**. Put it away for a day. Read the words without music. Cut the first verse if the second starts the story better, which happens often. Ask a listener what the song is about. If the answer surprises you, fix the song, not the listener.`,
      'Map a song you admire: list each section, its length in bars, and the one thing that changes.',
    ),
    l(
      'credits',
      'Together',
      'Co-writing and credits',
      15,
      ['credit'],
      ['wipo', 'cisac'],
      `
In most countries copyright in a song begins when it is created, without registering. It protects the words and music you wrote, not the idea behind them.

A song and a recording of it are **two different things** with separate rights, and often different owners.

When you write together, agree the **split** the same day. Shares must add up to 100%. Equal shares are simple. Other splits are fine if everyone agrees. Write down names, legal names, date, song title and percentages, and have everyone confirm in writing.

Authors' societies collect money when songs are performed or broadcast. CISAC links more than 200 of them around the world. You normally join one yourself.

This is general education, not legal advice.`,
      'Make a one-page split sheet. Fill it in for a real or imagined song with three writers.',
    ),
  ],
  questions: [
    q(
      'sent',
      'idea',
      1,
      'Which is the most useful starting sentence?',
      [
        'A woman who keeps rehearsing a goodbye she never says',
        'Love',
        'A sad song in A minor',
        'Something for the radio',
      ],
      'It has a person, a want and a problem.',
    ),
    q(
      'limit',
      'idea',
      1,
      'Why set a short time limit for a first draft?',
      [
        'A rough whole song teaches more than a perfect line',
        'Long songs are illegal',
        'It saves paper',
        'Songs must be quick',
      ],
      'Finishing shows you what the song needs.',
    ),
    q(
      'collect',
      'idea',
      1,
      'What is the use of keeping overheard lines in one place?',
      ['You have real material when you start', 'You can sell them', 'They replace melody', 'They prove copyright'],
      'Ideas are easier to find when collected early.',
    ),
    q(
      'leap',
      'melody',
      1,
      'Where does a leap in a melody usually work best?',
      ['Where the feeling is strongest', 'On every note', 'Only at the very end', 'Never'],
      'A leap draws attention.',
    ),
    q(
      'range',
      'melody',
      1,
      'How can you make a chorus feel bigger than the verse?',
      [
        'Keep the verse lower and let the chorus climb',
        'Sing both the same',
        'Make the verse louder',
        'Use fewer rests in the verse',
      ],
      'Contrast in range creates lift.',
    ),
    q(
      'rest',
      'melody',
      1,
      'What does a rest give the listener?',
      ['Space to take in the phrase', 'A mistake to notice', 'A new key', 'Nothing'],
      'Silence frames a phrase.',
    ),
    q(
      'show',
      'lyric',
      1,
      'Which line shows instead of telling?',
      ['Your coat still hangs behind the door', 'I am very lonely', 'I feel bad today', 'Love is hard'],
      'It is something you can see.',
    ),
    q(
      'stress',
      'lyric',
      1,
      'A word sounds odd because the tune stresses the wrong syllable. What should you do?',
      ['Change the word or the rhythm', 'Sing it louder', 'Add reverb', 'Leave it'],
      'Strong syllables belong on strong beats.',
    ),
    q(
      'rhyme',
      'lyric',
      1,
      'When is a rhyme a problem?',
      ['When the word is there only because it rhymes', 'When it is a near rhyme', 'When it is in Swahili', 'Always'],
      'Meaning comes before rhyme.',
    ),
    q(
      'bridge',
      'form',
      1,
      'What is a bridge for?',
      ['A new view, usually heard once', 'Repeating the chorus', 'Introducing the band', 'Ending the song'],
      'It refreshes the listener before the last chorus.',
    ),
    q(
      'chorus',
      'form',
      1,
      'What normally stays the same each time in a chorus?',
      ['Both tune and words', 'Only the words', 'Only the tempo', 'Nothing'],
      'That is what makes it the chorus.',
    ),
    q(
      'about',
      'form',
      1,
      'A listener misunderstands your song. What is the best response?',
      ['Look again at the song', 'Explain it to them', 'Find another listener', 'Make it louder'],
      'You will not be there to explain it to everyone.',
    ),
    n('split', 'credit', 2, 'songwriter_split'),
    q(
      'two',
      'credit',
      1,
      'What is the difference between a song and a recording of it?',
      [
        'They are two works with separate rights',
        'They are the same thing',
        'Only the recording is protected',
        'Only hits are protected',
      ],
      'Composition and recording can have different owners.',
    ),
    q(
      'protects',
      'credit',
      1,
      'Must you register a song for copyright to begin?',
      [
        'In most countries no, it begins when the work is created',
        'Yes, everywhere',
        'Only if it is a hit',
        'Only if it has words',
      ],
      'Protection is automatic in most countries. Registering can still help you prove it.',
    ),
    q(
      'when',
      'credit',
      1,
      'When is the best time to agree splits?',
      ['The day you write the song', 'After it earns money', 'When a lawyer calls', 'Never'],
      'Everyone still remembers and nothing is at stake yet.',
    ),
  ],
  checkpoints: [
    quiz('Songwriting check', ['idea', 'melody', 'lyric', 'form', 'credit']),
    work(
      'A complete song',
      'audio',
      ['idea', 'melody', 'lyric', 'form'],
      'A phone recording of voice, with or without one instrument, is enough. Put the lyrics and your one-sentence idea in the notes.',
      [
        'Write a song about a place you can describe from memory.',
        'Write a song as a conversation between two people.',
        'Write a song in which the chorus means something different the last time.',
      ],
      [
        ['clear', 'idea', 'The song matches the one-sentence idea'],
        ['tune', 'melody', 'The chorus melody is clearly different from the verse'],
        ['detail', 'lyric', 'The lyric uses concrete detail'],
        ['whole', 'form', 'The structure is complete'],
      ],
      3,
    ),
  ],
};
const vocals: Course = {
  slug: 'voice-and-recording',
  title: 'Voice and recording',
  pathway: 'vocals',
  level: 'beginner',
  order: 6,
  access: 'free',
  region: '',
  prerequisites: [],
  summary: 'Warm up with care, practise with purpose, and record a clean vocal at home.',
  objectives: o({
    care: 'Look after your voice and know when to stop',
    practice: 'Practise pitch, breath and words with a plan',
    mic: 'Set up a microphone and level for a clean take',
    takes: 'Record, choose and tidy several takes',
  }),
  sources: [S.voice, S.audio, S.mixing, S.webaudio],
  lessons: [
    l(
      'care',
      'Your voice',
      'Care comes first',
      15,
      ['care'],
      ['nidcd-voice'],
      `
Your voice is part of your body. It gets tired, and it can be hurt.

General habits recommended by the US National Institute on Deafness and Other Communication Disorders include drinking water, resting your voice when you are ill, not shouting or whispering for long, and using a microphone when you can.

**Stop if it hurts.** Singing should not cause pain. Hoarseness or loss of range that lasts is a reason to see a doctor, ideally an ear, nose and throat specialist.

Nobody can diagnose a voice problem from a recording or an app, and this course does not try.

Start gently: lip trills, humming and easy slides in the middle of your range for about five minutes. Cool down the same way.`,
      'Make a five-minute warm-up you can do anywhere. Use it every day this week and note how your voice feels.',
    ),
    l(
      'practice',
      'Your voice',
      'Practise with a plan',
      25,
      ['practice'],
      ['nidcd-voice'],
      `
Ten focused minutes beat an hour of singing your favourites.

- **Pitch**: play one note, listen, then sing it. Record it and compare. Listening first matters more than singing louder.
- **Breath**: breathe low and quietly. Mark breaths in the lyrics where the sentence allows.
- **Words**: speak the lyric in rhythm before you sing it. Open vowels carry the sound, and consonants carry the meaning.
- **Interpretation**: decide who is speaking, to whom, and what just happened.

Work on the hardest four bars, slowly, then put them back in the song. If the song is too high, change the key. That is what professionals do.`,
      'Choose four difficult bars. Record them on Monday and Friday and write what changed.',
    ),
    l(
      'microphone',
      'Recording',
      'Microphone and room',
      25,
      ['mic'],
      ['live-audio', 'webaudio'],
      `
The **room** matters more than the microphone. Soft things absorb echo: curtains, a full wardrobe, a mattress against a wall. Turn off fans and fridges nearby.

**Distance**: about a hand's width, 10 to 20 cm. Closer adds bass and breath noise. Further adds room.

**Pops** from P and B: use a pop filter, or point the microphone slightly past your mouth.

**Level**: sing the loudest part and set the gain so peaks reach around -12 to -6 dBFS. Clipping cannot be repaired. A quiet recording can be turned up.

**Headphones** should be closed and not too loud, so the backing does not leak into the microphone.

Record ten seconds of silence too. It tells you how noisy the room is.`,
      'Record the same line at 5, 15 and 50 cm. Describe the difference.',
    ),
    l(
      'takes',
      'Recording',
      'Takes, comping and tidying',
      25,
      ['takes'],
      ['live-mixing'],
      `
Sing the whole song three times before you stop to fix anything. The best feeling is often in a take with a small mistake.

**Comping** means building one vocal from the best parts of several takes. Choose by phrase, not by word. Join in breaths or silence with a short crossfade.

Then tidy, in this order:

1. Cut noise between phrases, but keep natural breaths.
2. Lower the loudest words by hand.
3. EQ: remove rumble below the voice.
4. Compress gently.
5. Add reverb or delay last.

Pitch correction is a tool. Light use saves a great take. It does not replace one.`,
      'Record three full takes, comp them, and keep the best single take beside it. Ask someone which feels better.',
    ),
  ],
  questions: [
    q(
      'pain',
      'care',
      1,
      'Singing starts to hurt. What should you do?',
      ['Stop', 'Sing louder to push through', 'Whisper instead', 'Drink coffee and go on'],
      'Pain is a reason to stop.',
    ),
    q(
      'doc',
      'care',
      1,
      'Hoarseness has lasted for weeks. Who can find out why?',
      ['A doctor, ideally an ear, nose and throat specialist', 'An app', 'Your producer', 'An online quiz'],
      'Only a medical examination can.',
    ),
    q(
      'ill',
      'care',
      1,
      'What is recommended when you are ill?',
      ['Rest your voice', 'Practise twice as long', 'Shout to clear it', 'Whisper all day'],
      'A tired or ill voice needs rest.',
    ),
    q(
      'pitch',
      'practice',
      1,
      'What is the best way to improve pitch?',
      ['Listen first, sing, record and compare', 'Always sing louder', 'Only sing with reverb', 'Avoid recording'],
      'Accurate listening leads accurate singing.',
    ),
    q(
      'key',
      'practice',
      1,
      'A song is too high for you. What is a sensible choice?',
      ['Change the key', 'Force the high notes', 'Give up the song', 'Sing it faster'],
      'Keys are chosen to suit the singer.',
    ),
    q(
      'hard',
      'practice',
      1,
      'How should you practise a difficult passage?',
      [
        'Slowly, in a few bars, then back in the song',
        'Only at full speed',
        'By skipping it',
        'By singing the whole song fifty times',
      ],
      'Small sections improve fastest.',
    ),
    q(
      'dist',
      'mic',
      1,
      'About how far from the microphone is a good start?',
      ['10 to 20 cm', 'Touching it', '1 metre', '3 metres'],
      'Close enough for detail, far enough to avoid pops.',
    ),
    q(
      'peak',
      'mic',
      1,
      'Where should your loudest notes peak while recording?',
      ['Around -12 to -6 dBFS', 'At 0 dBFS', 'Above 0 dBFS', 'Around -60 dBFS'],
      'It leaves room so nothing clips.',
    ),
    q(
      'room',
      'mic',
      1,
      'What most improves a home vocal recording?',
      ['A quiet room with soft surfaces', 'A longer cable', 'A louder singer', 'A higher file size'],
      'Echo and noise cannot be removed easily.',
    ),
    q(
      'comp',
      'takes',
      1,
      'What is comping?',
      [
        'Building one vocal from the best parts of several takes',
        'Compressing a vocal',
        'Copying another singer',
        'Playing chords',
      ],
      'It is short for compositing.',
    ),
    q(
      'join',
      'takes',
      1,
      'Where should you join two takes?',
      ['In a breath or silence', 'In the middle of a vowel', 'On the loudest word', 'Anywhere'],
      'Joins are hidden best there.',
    ),
    q(
      'order',
      'takes',
      1,
      'Which comes last when tidying a vocal?',
      ['Reverb or delay', 'Cutting noise', 'Removing rumble', 'Evening out loud words'],
      'Effects should act on a clean signal.',
    ),
  ],
  checkpoints: [
    quiz('Voice and recording check', ['care', 'practice', 'mic', 'takes']),
    work(
      'A recorded vocal',
      'audio',
      ['mic', 'takes', 'practice'],
      'Sing something you wrote, something traditional that is out of copyright, or a song you have permission to record.',
      [
        'Record a verse and chorus with no instruments.',
        'Record a verse and chorus with one harmony part.',
        'Record the same verse twice with two different moods.',
      ],
      [
        ['clean', 'mic', 'The recording is free of clipping and strong echo'],
        ['sung', 'practice', 'Pitch and words are secure'],
        ['edit', 'takes', 'Edits cannot be heard'],
        ['feel', 'practice', 'The performance has a clear intention'],
      ],
      3,
    ),
  ],
};
const business: Course = {
  slug: 'music-business',
  title: 'Music business essentials',
  pathway: 'business',
  level: 'beginner',
  order: 7,
  access: 'free',
  region: 'General, with Kenya and East Africa noted',
  prerequisites: [],
  summary: 'Know what you own, release music properly, and understand where the money comes from.',
  objectives: o({
    rights: 'Tell apart the rights in a song and in a recording',
    release: 'Plan a release with correct metadata',
    money: 'Work out what reaches you after everyone’s share',
    deals: 'Read the main points of an agreement and know when to get advice',
    kenya: 'Know which bodies to check with in Kenya',
  }),
  sources: [S.wipo, S.isrc, S.cisac, S.kecobo, S.cc],
  lessons: [
    l(
      'rights',
      'What you own',
      'Two copyrights',
      25,
      ['rights'],
      ['wipo', 'cisac'],
      `
Every recorded song holds **two** works.

1. **The composition**: melody and words. It belongs at first to the writers, who may share it with a publisher.
2. **The sound recording**, often called the **master**. It usually belongs to whoever arranged and paid for it, such as the artist or a label.

Under the Berne Convention, protection is automatic in most countries. Registration can still help you prove dates and ownership.

Common uses, and whose permission they need:

- Streaming: both works
- A cover version: the composition
- Sampling: both works
- Music in a film ("sync"): both works

Copyright protects expression, not ideas. A chord progression or a title alone is usually free to use.

This is general education. Laws differ by country.`,
      'Choose a song. Find the writers and the recording owner from its credits, and list them separately.',
    ),
    l(
      'kenya',
      'What you own',
      'Kenya and East Africa',
      20,
      ['kenya', 'rights'],
      ['kecobo'],
      `
In Kenya, the **Kenya Copyright Board (KECOBO)** administers copyright. It offers registration, works on enforcement, and licenses **collective management organisations (CMOs)**.

CMOs collect from places that play music, such as broadcasters, venues, hotels and public transport, and pay rights holders.

**Which CMOs hold a licence changes.** KECOBO published a notice covering 10 December 2026 to 9 December 2027. Before you join or pay one, open copyright.go.ke and check the current notice yourself. Do not rely on an older list, including one in a course.

Ask any CMO: which rights do you collect for, what do you keep, when do you pay, and what statement will I get?

Uganda, Tanzania, Rwanda and others each have their own law and offices. Start from the official copyright office of each country.`,
      'Find the current CMO licensing notice on the KECOBO website. Write down its dates and who it names.',
    ),
    l(
      'release',
      'Releasing',
      'Plan a release',
      30,
      ['release'],
      ['isrc'],
      `
Work backwards from the date. Allow at least four weeks.

**Codes**

- **ISRC** identifies one recording. A remix or live version needs its own. It has 12 characters, and it does not identify the song or the performer.
- **UPC/EAN** identifies the whole release.

**Metadata** is how you get found and paid. Check spelling, writers' legal names, splits, featured artists, language and explicit labels. One wrong letter can send money to someone else.

**Before release**: finished master, artwork you own, signed splits, samples cleared, store links.

**After**: keep talking about it. Most of the work of a release comes after the day itself.

Never pay for streams, followers or playlist places. Services remove them and may remove you.`,
      'Write a four-week plan for one song, with a person’s name beside every task.',
    ),
    l(
      'money',
      'Money',
      'Where it comes from',
      25,
      ['money'],
      ['cisac', 'wipo'],
      `
An independent artist may earn from streaming and sales, performance royalties, live shows, merchandise, teaching, sync licences and brand work. Few rely on one.

Always work from what is left:

Received by you = total x (100 - their percentage) / 100

If a release earns KES 40,000 and your distributor keeps 15%, KES 34,000 remains. If a manager then takes 20% of that, you have KES 27,200. **Order matters**, so ask whether each percentage is taken before or after the others, and whether costs come off first.

Keep a simple record: date, source, amount, cost. Put some aside for tax, and ask the tax authority or an accountant what applies to you.

No course can tell you what you will earn. Be careful with anyone who says they can.`,
      'List every way you could earn from one song. Mark which ones are open to you this month.',
    ),
    l(
      'agreements',
      'Working with others',
      'Agreements and partnerships',
      25,
      ['deals'],
      ['wipo', 'cc-by'],
      `
Read every agreement for seven things: **who, what, where, how long, how much, how it ends, and who owns it after**.

Words to slow down for:

- **Assignment**: you give ownership away.
- **Licence**: you allow a use and keep ownership.
- **Exclusive**: you cannot do it with anyone else.
- **In perpetuity**: for ever.
- **Recoup**: costs are paid back from your share first.

Be wary of pressure to sign today, of fees to be "discovered", and of anyone who tells you not to get advice.

For sponsorships, agree what you will post, when, for how long they may use your image, and that paid posts will be labelled.

This lesson cannot tell you whether a contract is good for you. A lawyer who works with music can.`,
      'Take any sample agreement. Find the seven things and underline what is missing.',
    ),
  ],
  questions: [
    q(
      'two',
      'rights',
      1,
      'A singer wants to release a cover. Whose work are they using?',
      ['The composition', 'The original master', 'Both always', 'Neither'],
      'They make a new recording of an existing song.',
    ),
    q(
      'sample',
      'rights',
      1,
      'You sample two seconds of a record. What needs permission?',
      [
        'Both the recording and the composition',
        'Nothing under three seconds',
        'Only the composition',
        'Only the artwork',
      ],
      'There is no general free length.',
    ),
    q(
      'idea',
      'rights',
      1,
      'What does copyright protect?',
      ['The expression of an idea', 'The idea itself', 'Any song title', 'A style of music'],
      'Ideas and styles are free to use.',
    ),
    q(
      'isrc',
      'release',
      1,
      'What does an ISRC identify?',
      ['One recording', 'An artist', 'A song in every version', 'A record label'],
      'Each version of a recording gets its own.',
    ),
    q(
      'remix',
      'release',
      1,
      'You release a remix of your track. What about the ISRC?',
      ['The remix needs its own', 'Use the same one', 'Remixes have none', 'Ask the listener'],
      'It is a different recording.',
    ),
    q(
      'fake',
      'release',
      1,
      'Someone offers 50,000 streams for a fee. What should you do?',
      ['Refuse. Services remove artificial streams', 'Accept a small amount', 'Accept if it is cheap', 'Ask for more'],
      'It breaks the rules and can remove your music.',
    ),
    n('left', 'money', 2, 'royalty_split'),
    q(
      'recoup',
      'deals',
      1,
      'What does "recoupable" mean for an advance?',
      ['It is paid back from your share before you earn more', 'It is a gift', 'It doubles', 'It is paid to your fans'],
      'You receive nothing more until it is paid back.',
    ),
    q(
      'assign',
      'deals',
      1,
      'What is the difference between a licence and an assignment?',
      ['With a licence you keep ownership', 'There is none', 'An assignment is shorter', 'A licence is always free'],
      'An assignment transfers ownership.',
    ),
    q(
      'today',
      'deals',
      1,
      'You are told to sign today or lose the deal. What is wise?',
      ['Take time and get advice', 'Sign quickly', 'Sign and read later', 'Ask for a pen'],
      'Pressure is a warning sign.',
    ),
    q(
      'keco',
      'kenya',
      1,
      'Which body licenses collective management organisations in Kenya?',
      ['The Kenya Copyright Board', 'The Kenya Revenue Authority', 'IFPI', 'Each radio station'],
      'KECOBO administers copyright and licenses them.',
    ),
    q(
      'current',
      'kenya',
      1,
      'How do you find out which CMOs are licensed now?',
      ['Check KECOBO’s current notice', 'Use last year’s list', 'Ask on social media', 'Join all of them'],
      'Licences are for a fixed period and change.',
    ),
    q(
      'collect',
      'kenya',
      1,
      'What does a CMO do?',
      [
        'Collects money for uses of music and pays rights holders',
        'Records albums',
        'Sells instruments',
        'Writes contracts for artists',
      ],
      'It manages rights for many owners together.',
    ),
  ],
  checkpoints: [
    quiz('Business check', ['rights', 'release', 'money', 'deals', 'kenya']),
    work(
      'A release plan',
      'text',
      ['release', 'rights', 'money'],
      'Write 400 to 800 words. Leave out private figures and personal details.',
      [
        'Plan the release of a first single by an independent artist.',
        'Plan the release of a song with two co-writers and a featured artist.',
        'Plan the release of a live recording from a small show.',
      ],
      [
        ['dates', 'release', 'The plan works back from the date with real tasks'],
        ['meta', 'release', 'Metadata and codes are covered correctly'],
        ['own', 'rights', 'Ownership of song and recording are kept apart'],
        ['sums', 'money', 'Likely costs and shares are worked out in the right order'],
      ],
      3,
    ),
  ],
};
export const COURSES: Course[] = [djFoundations, djIntermediate, djAdvanced, production, songwriting, vocals, business];
