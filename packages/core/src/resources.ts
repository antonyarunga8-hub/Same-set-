import { z } from 'zod';
import { actionSchema, conditionSchema, TRIGGER_IDS } from './automation';
import { httpsUrl, isoDate } from './schemas';
import type { StaffPermission } from './rbac';
import { PLATFORMS } from './marketing';
import { CURRENCY_IDS, OFFER_KINDS } from './money';
import { COURSE_LEVELS, SOUND_KINDS } from './academy';

/** One definition drives the API validator, the admin table, the edit form, CSV export and the Firestore indexes. */
export type Field = {
  name: string;
  label: string;
  type:
    | 'text'
    | 'textarea'
    | 'markdown'
    | 'select'
    | 'date'
    | 'datetime'
    | 'number'
    | 'tags'
    | 'bool'
    | 'json'
    | 'url'
    | 'email';
  options?: readonly string[];
  required?: boolean;
  max?: number;
  default?: unknown;
  table?: boolean;
  filter?: boolean;
  help?: string;
  readOnly?: boolean;
};
export interface Resource {
  key: string;
  label: string;
  one: string;
  about: string;
  collection: string;
  titleField: string;
  read: StaffPermission;
  write: StaffPermission;
  export: StaffPermission;
  fields: Field[];
  /** Setting `field` to one of `values` needs an extra permission: this is the human approval gate. */
  gates?: { field: string; values: string[]; permission: StaffPermission }[];
  orderBy?: string;
}

const f = (name: string, label: string, type: Field['type'] = 'text', x: Partial<Field> = {}): Field => ({
  name,
  label,
  type,
  ...x,
});
const sel = (name: string, label: string, options: readonly string[], x: Partial<Field> = {}): Field => ({
  name,
  label,
  type: 'select',
  options,
  default: options[0],
  table: true,
  filter: true,
  ...x,
});

export const RESOURCES: Record<string, Resource> = {
  crm: {
    key: 'crm',
    label: 'Relationships',
    one: 'contact',
    about: 'Artists, fans, venues, promoters, partners and leads.',
    collection: 'crmContacts',
    titleField: 'name',
    read: 'crm.read',
    write: 'crm.write',
    export: 'crm.export',
    fields: [
      f('name', 'Name', 'text', { required: true, table: true }),
      sel('kind', 'Kind', ['lead', 'artist', 'fan', 'venue', 'promoter', 'partner']),
      sel('stage', 'Stage', ['new', 'contacted', 'in_discussion', 'onboarding', 'active', 'dormant', 'closed']),
      f('organisation', 'Organisation', 'text', { table: true }),
      f('email', 'Email', 'email'),
      f('phone', 'Phone', 'text', { max: 40 }),
      f('assignee', 'Assigned to (handle)', 'text', { table: true }),
      sel('source', 'Source', ['manual', 'platform', 'authorized_import'], { table: false }),
      f('marketingConsent', 'Consented to marketing', 'bool', { help: 'Tick only with a recorded opt-in.' }),
      f('tags', 'Segments', 'tags'),
      f('notes', 'Notes', 'textarea'),
    ],
  },
  tickets: {
    key: 'tickets',
    label: 'Support',
    one: 'ticket',
    about: 'Requests from fans and artists.',
    collection: 'tickets',
    titleField: 'subject',
    read: 'tickets.manage',
    write: 'tickets.manage',
    export: 'tickets.manage',
    fields: [
      f('subject', 'Subject', 'text', { required: true, table: true }),
      sel('status', 'Status', ['open', 'in_progress', 'waiting', 'resolved', 'closed']),
      sel('priority', 'Priority', ['normal', 'low', 'high', 'urgent']),
      sel('category', 'Category', [
        'account',
        'autograph',
        'artist',
        'event',
        'privacy',
        'billing',
        'music',
        'academy',
        'other',
      ]),
      f('assignee', 'Assigned to (handle)', 'text', { table: true }),
      f('body', 'Request', 'textarea'),
      f('reply', 'Reply to requester', 'textarea', { help: 'Saving a new reply notifies the requester.' }),
    ],
  },
  venues: {
    key: 'venues',
    label: 'Venues',
    one: 'venue',
    about: 'Places where events happen.',
    collection: 'venues',
    titleField: 'name',
    read: 'events.manage',
    write: 'events.manage',
    export: 'events.manage',
    fields: [
      f('name', 'Name', 'text', { required: true, table: true }),
      f('city', 'City', 'text', { required: true, table: true }),
      f('country', 'Country', 'text', { required: true, table: true }),
      f('address', 'Address'),
      f('capacity', 'Capacity', 'number', { table: true }),
      f('website', 'Website', 'url'),
      f('accessibility', 'Accessibility information', 'textarea'),
    ],
  },
  events: {
    key: 'events',
    label: 'Events',
    one: 'event',
    about: 'Concerts, festivals and tour dates, with where each listing came from.',
    collection: 'events',
    titleField: 'title',
    read: 'events.manage',
    write: 'events.manage',
    export: 'events.manage',
    fields: [
      f('title', 'Title', 'text', { required: true, table: true }),
      f('artistName', 'Artist', 'text', { required: true, table: true }),
      f('artistId', 'Same Set artist ID', 'text', { help: 'Leave empty if the artist is not on Same Set.' }),
      f('tour', 'Tour'),
      sel('kind', 'Kind', ['concert', 'festival', 'tour_date'], { table: false }),
      f('venueName', 'Venue', 'text', { table: true }),
      f('city', 'City', 'text', { required: true }),
      f('country', 'Country', 'text', { required: true }),
      f('date', 'Date', 'date', { required: true, table: true }),
      f('startTime', 'Start time', 'text', { max: 5 }),
      f('organizer', 'Organizer'),
      f('ticketUrl', 'Official ticket link', 'url'),
      f('description', 'Description', 'textarea'),
      sel('source', 'Source', ['verified', 'partner', 'community']),
      sel('status', 'Status', ['draft', 'published', 'completed', 'cancelled', 'rejected']),
    ],
  },
  content: {
    key: 'content',
    label: 'Content',
    one: 'entry',
    about: 'Pages, stories, blog, help and FAQ.',
    collection: 'content',
    titleField: 'title',
    read: 'content.edit',
    write: 'content.edit',
    export: 'content.edit',
    gates: [{ field: 'status', values: ['approved', 'scheduled', 'published'], permission: 'content.publish' }],
    fields: [
      f('title', 'Title', 'text', { required: true, table: true }),
      f('slug', 'Slug', 'text', {
        required: true,
        table: true,
        max: 80,
        help: 'Lowercase words joined by hyphens. Use "home" for the homepage.',
      }),
      sel('type', 'Type', ['blog', 'homepage', 'landing', 'editorial', 'concert_story', 'announcement', 'help', 'faq']),
      sel('status', 'Status', ['draft', 'in_review', 'approved', 'scheduled', 'published', 'archived']),
      f('summary', 'Summary', 'textarea', { max: 400 }),
      f('body', 'Body', 'markdown', { max: 60000 }),
      f('publishAt', 'Publish at', 'datetime'),
      f('seoTitle', 'SEO title', 'text', { max: 70 }),
      f('seoDescription', 'SEO description', 'textarea', { max: 170 }),
      f('socialImageId', 'Social image (media ID)', 'text', { max: 40 }),
    ],
  },
  campaigns: {
    key: 'campaigns',
    label: 'Campaigns',
    one: 'campaign',
    about: 'Marketing campaigns and their approvals.',
    collection: 'campaigns',
    titleField: 'name',
    read: 'campaigns.manage',
    write: 'campaigns.manage',
    export: 'campaigns.manage',
    gates: [{ field: 'status', values: ['approved', 'active'], permission: 'campaigns.approve' }],
    fields: [
      f('name', 'Name', 'text', { required: true, table: true }),
      sel('status', 'Status', ['draft', 'in_review', 'approved', 'active', 'completed', 'cancelled']),
      f('objective', 'Objective', 'textarea', { required: true }),
      f('audience', 'Audience', 'text', { table: true }),
      f('channels', 'Channels', 'tags'),
      f('startDate', 'Starts', 'date', { table: true }),
      f('endDate', 'Ends', 'date', { table: true }),
      f('kpis', 'KPIs', 'textarea'),
      f('notes', 'Notes', 'textarea'),
    ],
  },
  calendar: {
    key: 'calendar',
    label: 'Marketing calendar',
    one: 'entry',
    about: 'January to June 2027, editable.',
    collection: 'calendar',
    titleField: 'topic',
    read: 'campaigns.manage',
    write: 'campaigns.manage',
    export: 'campaigns.manage',
    orderBy: 'date',
    gates: [
      { field: 'approval', values: ['approved'], permission: 'campaigns.approve' },
      { field: 'publishing', values: ['published'], permission: 'campaigns.approve' },
    ],
    fields: [
      f('date', 'Date', 'date', { required: true, table: true }),
      f('week', 'Week', 'number', { required: true, table: true, filter: true }),
      f('campaign', 'Campaign', 'text', { required: true }),
      sel('platform', 'Platform', PLATFORMS),
      f('audience', 'Audience'),
      f('pillar', 'Content pillar'),
      f('topic', 'Topic', 'text', { required: true, table: true }),
      f('format', 'Format', 'text', { table: true }),
      f('caption', 'Caption', 'textarea'),
      f('hashtags', 'Hashtags', 'tags'),
      f('brief', 'Creative brief', 'textarea'),
      f('assets', 'Asset requirements', 'textarea'),
      f('cta', 'Call to action'),
      f('owner', 'Responsible role or owner'),
      sel('approval', 'Approval', ['pending', 'changes_requested', 'approved']),
      sel('publishing', 'Publishing', ['planned', 'ready', 'published', 'skipped']),
      f('kpis', 'KPI to measure'),
      f('target', 'Target (number)', 'number', { help: 'Set by your team. Nothing is pre-filled.' }),
      f('actual', 'Measured result (number)', 'number', { help: 'Copy from the platform after publishing.' }),
      f('resultSource', 'Where the result was read'),
    ],
  },
  offers: {
    key: 'offers',
    label: 'Plans and prices',
    one: 'plan or product',
    about: 'What people can buy. Nothing is for sale until you set a price and make it available.',
    collection: 'offers',
    titleField: 'title',
    read: 'finance.read',
    write: 'finance.plans',
    export: 'finance.read',
    fields: [
      f('title', 'Title', 'text', { required: true, table: true, max: 80 }),
      sel('kind', 'Kind', OFFER_KINDS),
      sel('status', 'Status', ['draft', 'available', 'retired']),
      sel('currency', 'Currency', CURRENCY_IDS, { filter: false }),
      f('price', 'Price', 'number', { table: true, help: 'In whole units, for example 250 or 4.99.' }),
      sel('interval', 'Paid', ['once', 'month', 'year'], { filter: false }),
      f('about', 'What is included', 'textarea', { max: 1000 }),
      f('byPaystack', 'Card and Airtel Money (Paystack)', 'bool'),
      f('byMpesa', 'M-Pesa (KES only)', 'bool'),
      f('byPaypal', 'PayPal (USD only)', 'bool'),
      f('unlocks', 'Unlocks (course slug, asset pack or event ID)', 'text', {
        max: 120,
        help: 'Leave empty for memberships and artist plans.',
      }),
      f('artistId', 'Artist who earns from this (ID)', 'text', { max: 120 }),
      f('artistPercent', 'Artist’s share (%)', 'number'),
      f('stock', 'How many can be sold', 'number', { help: 'Leave empty for no limit.' }),
    ],
  },
  sounds: {
    key: 'sounds',
    label: 'Sound library',
    one: 'sound',
    about: 'Loops, one-shots, stems and tracks we have the right to share. Never commercial music.',
    collection: 'sounds',
    titleField: 'title',
    read: 'academy.edit',
    write: 'academy.edit',
    export: 'academy.edit',
    gates: [{ field: 'status', values: ['published'], permission: 'academy.review' }],
    fields: [
      f('title', 'Title', 'text', { required: true, table: true }),
      sel('kind', 'Kind', SOUND_KINDS),
      sel('status', 'Status', ['draft', 'under_review', 'published', 'archived']),
      f('genre', 'Genre', 'text', { max: 40, table: true }),
      sel('level', 'Level', COURSE_LEVELS, { table: false, filter: false }),
      f('bpm', 'BPM', 'number'),
      f('camelot', 'Key (Camelot, like 8A)', 'text', { max: 3 }),
      f('about', 'About', 'textarea', { max: 1000 }),
      sel('rights', 'Rights', ['own_work', 'licensed', 'public_domain'], { filter: false }),
      f('licence', 'Licence and proof', 'textarea', {
        required: true,
        max: 1000,
        help: 'Who owns it and what they allow.',
      }),
      f('licenceUrl', 'Licence link', 'url'),
      f('credit', 'Credit line', 'text'),
      f('download', 'May be downloaded', 'bool'),
      sel('access', 'Who can use it', ['free', 'member', 'pack'], { filter: false }),
      f('pack', 'Asset pack name', 'text', { max: 120, help: 'The same name a plan unlocks.' }),
      f('fileId', 'File ID', 'text', { max: 40, help: 'Filled in when you upload a file.' }),
    ],
  },
  automations: {
    key: 'automations',
    label: 'Automations',
    one: 'automation',
    about: 'When something happens, check conditions, then act.',
    collection: 'automations',
    titleField: 'name',
    read: 'automations.manage',
    write: 'automations.manage',
    export: 'automations.manage',
    fields: [
      f('name', 'Name', 'text', { required: true, table: true }),
      sel('trigger', 'When', TRIGGER_IDS),
      f('conditions', 'Conditions (JSON list)', 'json', { default: [] }),
      f('actions', 'Actions (JSON list)', 'json', { default: [], required: true }),
      f('enabled', 'Enabled', 'bool', { table: true }),
    ],
  },
};

function fieldSchema(x: Field, res: string): z.ZodType {
  let b: z.ZodType;
  switch (x.type) {
    case 'number':
      b = z.number().min(0).max(1e12).nullable();
      break;
    case 'bool':
      b = z.boolean();
      break;
    case 'tags':
      b = z.array(z.string().trim().min(1).max(60)).max(40);
      break;
    case 'select':
      b = z.enum(x.options as [string, ...string[]]);
      break;
    case 'date':
      b = x.required ? isoDate : isoDate.or(z.literal(''));
      break;
    case 'datetime':
      b = z.iso.datetime().or(z.literal(''));
      break;
    case 'url':
      b = httpsUrl.or(z.literal(''));
      break;
    case 'email':
      b = z.email().max(200).or(z.literal(''));
      break;
    case 'json':
      b = x.name === 'actions' ? z.array(actionSchema).min(1).max(10) : z.array(conditionSchema).max(10);
      break;
    default: {
      let t = z
        .string()
        .trim()
        .max(x.max ?? (x.type === 'text' ? 200 : 8000));
      if (x.required) t = t.min(1, `${x.label} is required`);
      if (res === 'content' && x.name === 'slug')
        t = t.regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Lowercase words joined by hyphens');
      b = t;
    }
  }
  return b;
}
const EMPTY: Partial<Record<Field['type'], unknown>> = { number: null, bool: false, tags: [], json: [] };
export function resourceSchema(key: string) {
  const r = RESOURCES[key]!;
  return z.strictObject(
    Object.fromEntries(
      r.fields.map((x) => {
        const b = fieldSchema(x, key);
        return [x.name, x.required ? b : b.default((x.default ?? (x.type in EMPTY ? EMPTY[x.type] : '')) as never)];
      }),
    ),
  );
}
export function resourcePatchSchema(key: string) {
  const r = RESOURCES[key]!;
  return z.strictObject(Object.fromEntries(r.fields.map((x) => [x.name, fieldSchema(x, key).optional()])));
}
/** Word prefixes, for Firestore array-contains search. */
export function searchTokens(...text: unknown[]): string[] {
  const out = new Set<string>();
  for (const w of text
    .filter((t) => typeof t === 'string')
    .join(' ')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u))
    for (let i = 2; i <= Math.min(w.length, 12); i++) out.add(w.slice(0, i));
  return [...out].slice(0, 200);
}
export const searchKey = (q: string) =>
  (
    q
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length > 1)
      .sort((a, b) => b.length - a.length)[0] ?? ''
  ).slice(0, 12);

export function toCsv(rows: Record<string, unknown>[], cols: string[]): string {
  const cell = (v: unknown) => {
    let t =
      v == null
        ? ''
        : Array.isArray(v) && v.every((x) => typeof x === 'string')
          ? v.join(' ')
          : typeof v === 'object'
            ? JSON.stringify(v)
            : String(v);
    if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(t)) t = `'${t}`; // spreadsheet formula injection
    return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n');
}
