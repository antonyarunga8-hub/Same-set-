export const STAFF_PERMISSIONS = [
  'users.read',
  'users.manage',
  'roles.manage',
  'artists.verify',
  'events.manage',
  'autographs.oversee',
  'content.edit',
  'content.publish',
  'media.manage',
  'crm.read',
  'crm.write',
  'crm.export',
  'campaigns.manage',
  'campaigns.approve',
  'automations.manage',
  'tickets.manage',
  'moderation.act',
  'analytics.read',
  'audit.read',
  'ai.marketing',
  'music.manage',
  'finance.read',
  'finance.refund',
  'finance.payout',
  'finance.plans',
  'academy.edit',
  'academy.review',
  'academy.teach',
  'academy.certify',
  'academy.analytics',
] as const;
export type StaffPermission = (typeof STAFF_PERMISSIONS)[number];

export const STAFF_ROLES = {
  super_admin: { label: 'Super Administrator', permissions: [...STAFF_PERMISSIONS] },
  platform_admin: {
    label: 'Platform Administrator',
    permissions: [
      'users.read',
      'users.manage',
      'artists.verify',
      'events.manage',
      'autographs.oversee',
      'media.manage',
      'automations.manage',
      'analytics.read',
      'audit.read',
      'music.manage',
      'academy.analytics',
    ],
  },
  operations_manager: {
    label: 'Operations Manager',
    permissions: [
      'users.read',
      'events.manage',
      'tickets.manage',
      'crm.read',
      'crm.write',
      'automations.manage',
      'analytics.read',
    ],
  },
  artist_manager: {
    label: 'Artist Manager',
    permissions: ['artists.verify', 'autographs.oversee', 'events.manage', 'crm.read', 'crm.write'],
  },
  marketing_manager: {
    label: 'Marketing Manager',
    permissions: [
      'campaigns.manage',
      'campaigns.approve',
      'content.edit',
      'content.publish',
      'media.manage',
      'crm.read',
      'analytics.read',
      'ai.marketing',
    ],
  },
  content_editor: { label: 'Content Editor', permissions: ['content.edit', 'media.manage', 'campaigns.manage'] },
  support_agent: { label: 'Support Agent', permissions: ['tickets.manage', 'crm.read', 'users.read'] },
  moderator: { label: 'Moderator', permissions: ['moderation.act', 'users.read'] },
  analyst: { label: 'Analyst', permissions: ['analytics.read', 'crm.read', 'academy.analytics'] },
  // Money is its own set of roles. No other role except Super Administrator can see a payment.
  finance_viewer: { label: 'Finance Viewer', permissions: ['finance.read'] },
  finance_manager: {
    label: 'Finance Manager',
    permissions: ['finance.read', 'finance.refund', 'finance.payout', 'finance.plans'],
  },
  academy_editor: { label: 'Academy Editor', permissions: ['academy.edit'] },
  academy_reviewer: { label: 'Academy Reviewer', permissions: ['academy.edit', 'academy.review'] },
  instructor: { label: 'Instructor', permissions: ['academy.edit', 'academy.teach', 'academy.analytics'] },
  mentor: { label: 'Mentor', permissions: ['academy.teach'] },
  academy_admin: {
    label: 'Academy Administrator',
    permissions: ['academy.edit', 'academy.review', 'academy.teach', 'academy.certify', 'academy.analytics'],
  },
} as const satisfies Record<string, { label: string; permissions: readonly StaffPermission[] }>;
export type StaffRole = keyof typeof STAFF_ROLES;
export const STAFF_ROLE_IDS = Object.keys(STAFF_ROLES) as [StaffRole, ...StaffRole[]];

export function staffPermissions(roles: readonly string[] = []): Set<StaffPermission> {
  const out = new Set<StaffPermission>();
  for (const r of roles)
    if (Object.hasOwn(STAFF_ROLES, r)) STAFF_ROLES[r as StaffRole].permissions.forEach((p) => out.add(p));
  return out;
}

export const ARTIST_PERMISSIONS = {
  'profile.edit': 'Edit the artist profile',
  'events.edit': 'Create and edit events',
  'editions.manage': 'Create autograph editions and signing sessions',
  'autographs.sign': 'Issue autographs as an authorized representative',
  'autographs.correct': 'Correct or revoke issued autographs',
  'posts.publish': 'Publish announcements',
  'reports.export': 'View statistics and export reports',
  'team.manage': 'Manage team members',
} as const;
export type ArtistPermission = keyof typeof ARTIST_PERMISSIONS;
export const ARTIST_PERMISSION_IDS = Object.keys(ARTIST_PERMISSIONS) as [ArtistPermission, ...ArtistPermission[]];
