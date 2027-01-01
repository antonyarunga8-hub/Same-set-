/** Writes firestore.indexes.json. Admin list indexes come from the same RESOURCES definition that builds the queries. */
import { writeFileSync } from 'node:fs';
import { RESOURCES } from '../packages/core/src/index';

type F = { fieldPath: string; order?: 'ASCENDING' | 'DESCENDING'; arrayConfig?: 'CONTAINS' };
const A = (fieldPath: string): F => ({ fieldPath, order: 'ASCENDING' }),
  D = (fieldPath: string): F => ({ fieldPath, order: 'DESCENDING' }),
  C = (fieldPath: string): F => ({ fieldPath, arrayConfig: 'CONTAINS' });
const indexes: { collectionGroup: string; queryScope: 'COLLECTION'; fields: F[] }[] = [];
const add = (collectionGroup: string, ...fields: F[]) =>
  indexes.push({ collectionGroup, queryScope: 'COLLECTION', fields });

for (const r of Object.values(RESOURCES)) {
  const order = r.orderBy ?? 'updatedAt';
  for (const filter of [null, ...r.fields.filter((f) => f.filter).map((f) => f.name)])
    for (const search of [false, true])
      for (const o of [A, D])
        add(r.collection, A('archived'), ...(filter ? [A(filter)] : []), ...(search ? [C('tokens')] : []), o(order));
}
for (const source of [false, true])
  for (const search of [false, true])
    for (const o of [A, D])
      add('events', A('status'), ...(source ? [A('source')] : []), ...(search ? [C('tokens')] : []), o('date'));
add('artists', A('verified'), A('name'));
add('artists', A('verified'), C('tokens'), A('name'));
add('notifications', A('uid'), D('at'));
add('posts', A('removed'), A('communityId'), D('at'));
add('posts', A('removed'), A('scope'), A('authorUid'), D('at'));
add('posts', A('removed'), A('artistId'), D('at'));
add('autographs', A('artistId'), D('issuedAt'));
add('content', A('status'), A('publishAt'));
add('automationRuns', A('status'), A('nextAt'));
add('automationRuns', A('status'), A('leaseUntil'));
add('outbox', A('status'), A('at'));
for (const f of ['eventIds', 'concerts', 'profile.genres', 'profile.favouriteArtists', 'profile.humour'])
  add('matchIndex', A('discoverable'), C(f));

const group = (collectionGroup: string, fieldPath: string) => ({
  collectionGroup,
  fieldPath,
  indexes: [
    { order: 'ASCENDING', queryScope: 'COLLECTION' },
    { order: 'DESCENDING', queryScope: 'COLLECTION' },
    { arrayConfig: 'CONTAINS', queryScope: 'COLLECTION' },
    { order: 'ASCENDING', queryScope: 'COLLECTION_GROUP' },
  ],
});
const fieldOverrides = [
  group('team', 'uid'),
  group('messages', 'from'),
  group('comments', 'authorUid'),
  group('reactions', 'uid'),
  group('members', 'uid'),
  { collectionGroup: 'rateLimits', fieldPath: 'expiresAt', ttl: true, indexes: [] },
];
writeFileSync('firestore.indexes.json', `${JSON.stringify({ indexes, fieldOverrides }, null, 2)}\n`);
console.log(`${indexes.length} composite indexes, ${fieldOverrides.length} field overrides.`);
