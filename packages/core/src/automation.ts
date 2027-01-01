import { z } from 'zod';
import { STAFF_ROLE_IDS } from './rbac';

export const TRIGGERS = {
  'user.registered': 'A fan finishes registration',
  'artist.applied': 'An artist applies for verification',
  'artist.approved': 'An artist is verified',
  'event.published': 'An event is published',
  'event.completed': 'An event is marked completed',
  'autograph.issued': 'An autograph is issued',
  'wallet.event_shared': 'Two discoverable fans save the same event',
  'ticket.created': 'A support ticket is opened',
  'content.approved': 'Content is approved',
  'calendar.kpi_reached': 'A calendar entry records results above its target',
  'report.created': 'Something is reported',
} as const;
export type Trigger = keyof typeof TRIGGERS;
export const TRIGGER_IDS = Object.keys(TRIGGERS) as [Trigger, ...Trigger[]];

export const conditionSchema = z.object({
  field: z
    .string()
    .regex(/^[a-zA-Z][a-zA-Z0-9]*$/)
    .max(60),
  op: z.enum(['eq', 'neq', 'gte', 'lte', 'contains', 'exists']),
  value: z.union([z.string().max(200), z.number(), z.boolean()]).optional(),
});
export const actionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('notify_subject'),
    title: z.string().min(1).max(120),
    body: z.string().max(400),
    link: z.string().startsWith('/').max(200).default('/app'),
    promotional: z.boolean().default(false),
  }),
  z.object({ type: z.literal('notify_attendees'), title: z.string().min(1).max(120), body: z.string().max(400) }),
  z.object({
    type: z.literal('notify_role'),
    role: z.enum(STAFF_ROLE_IDS),
    title: z.string().min(1).max(120),
    body: z.string().max(400),
    link: z.string().startsWith('/').max(200).default('/admin'),
  }),
  z.object({ type: z.literal('create_ticket'), subject: z.string().min(1).max(160), category: z.string().max(40) }),
  z.object({ type: z.literal('assign_ticket'), role: z.enum(STAFF_ROLE_IDS) }),
  z.object({ type: z.literal('create_crm_contact'), kind: z.enum(['artist', 'fan', 'lead']) }),
  z.object({ type: z.literal('create_campaign_draft'), name: z.string().min(1).max(160) }),
  z.object({ type: z.literal('schedule_content') }),
  z.object({ type: z.literal('suggest_connection') }),
]);
export type Condition = z.infer<typeof conditionSchema>;
export type Action = z.infer<typeof actionSchema>;

export function conditionsMet(conditions: Condition[], p: Record<string, unknown>): boolean {
  return conditions.every(({ field, op, value }) => {
    const x = Object.hasOwn(p, field) ? p[field] : undefined;
    switch (op) {
      case 'exists':
        return x !== undefined && x !== null && x !== '';
      case 'eq':
        return x === value;
      case 'neq':
        return x !== value;
      case 'gte':
        return typeof x === 'number' && typeof value === 'number' && x >= value;
      case 'lte':
        return typeof x === 'number' && typeof value === 'number' && x <= value;
      case 'contains':
        return (Array.isArray(x) || typeof x === 'string') && (x as string[]).includes(value as string);
    }
  });
}
/** `{{field}}` from the event payload. Unknown fields render empty. */
export const fill = (t: string, p: Record<string, unknown>) =>
  t.replace(/\{\{(\w+)\}\}/g, (_, k: string) => (Object.hasOwn(p, k) ? String(p[k] ?? '') : ''));

/** Installed (enabled) on request from Admin > Automations. */
export const DEFAULT_AUTOMATIONS: {
  id: string;
  name: string;
  trigger: Trigger;
  conditions: Condition[];
  actions: Action[];
}[] = [
  {
    id: 'artist-verification',
    name: 'Artist registration to verification workflow',
    trigger: 'artist.applied',
    conditions: [],
    actions: [
      { type: 'create_crm_contact', kind: 'artist' },
      {
        type: 'notify_role',
        role: 'artist_manager',
        title: 'New artist application',
        body: '{{name}} is waiting for verification.',
        link: '/admin/verification',
      },
    ],
  },
  {
    id: 'artist-studio',
    name: 'Artist approval enables the studio',
    trigger: 'artist.approved',
    conditions: [],
    actions: [
      {
        type: 'notify_subject',
        title: 'Your artist studio is open',
        body: '{{name}} is verified. You can now create editions and sign.',
        link: '/studio',
        promotional: false,
      },
    ],
  },
  {
    id: 'event-campaign',
    name: 'Concert publication drafts a campaign',
    trigger: 'event.published',
    conditions: [{ field: 'source', op: 'neq', value: 'community' }],
    actions: [{ type: 'create_campaign_draft', name: '{{title}}: launch' }],
  },
  {
    id: 'event-memories',
    name: 'Concert completion invites memories',
    trigger: 'event.completed',
    conditions: [],
    actions: [
      {
        type: 'notify_attendees',
        title: 'How was {{title}}?',
        body: 'Save the moment in your wallet while it is fresh.',
      },
    ],
  },
  {
    id: 'autograph-delivery',
    name: 'Autograph issuance notifies the fan',
    trigger: 'autograph.issued',
    conditions: [],
    actions: [
      {
        type: 'notify_subject',
        title: '{{artistName}} signed for you',
        body: 'Your autograph from {{eventTitle}} is in your wallet.',
        link: '/app/wallet',
        promotional: false,
      },
    ],
  },
  {
    id: 'shared-event',
    name: 'Shared event suggests a connection',
    trigger: 'wallet.event_shared',
    conditions: [],
    actions: [{ type: 'suggest_connection' }],
  },
  {
    id: 'onboarding',
    name: 'New registration onboarding',
    trigger: 'user.registered',
    conditions: [],
    actions: [
      {
        type: 'notify_subject',
        title: 'Welcome to Same Set',
        body: 'Start by adding a concert you remember.',
        link: '/app/wallet/new',
        promotional: false,
      },
    ],
  },
  {
    id: 'ticket-routing',
    name: 'Support ticket routing',
    trigger: 'ticket.created',
    conditions: [],
    actions: [{ type: 'assign_ticket', role: 'support_agent' }],
  },
  {
    id: 'content-schedule',
    name: 'Approved content is scheduled',
    trigger: 'content.approved',
    conditions: [{ field: 'publishAt', op: 'exists' }],
    actions: [{ type: 'schedule_content' }],
  },
  {
    id: 'kpi-alert',
    name: 'Campaign performance alert',
    trigger: 'calendar.kpi_reached',
    conditions: [],
    actions: [
      {
        type: 'notify_role',
        role: 'marketing_manager',
        title: 'Target reached',
        body: '{{topic}} on {{platform}} passed its target.',
        link: '/admin/r/calendar',
      },
    ],
  },
];
