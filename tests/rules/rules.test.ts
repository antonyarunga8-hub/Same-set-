import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { ref, uploadString, getBytes } from 'firebase/storage';
import { afterAll, beforeAll, describe, it } from 'vitest';

let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-rules',
    firestore: { host: '127.0.0.1', port: 8180, rules: readFileSync('../firestore.rules', 'utf8') },
    storage: { host: '127.0.0.1', port: 9199, rules: readFileSync('../storage.rules', 'utf8') },
  });
  await env.withSecurityRulesDisabled(async (c) => {
    const d = c.firestore();
    await setDoc(doc(d, 'conversations/a_b'), { members: ['a', 'b'] });
    await setDoc(doc(d, 'conversations/a_b/messages/1'), { from: 'a', body: 'hi', at: '1' });
    await setDoc(doc(d, 'notifications/n'), { uid: 'a' });
    await setDoc(doc(d, 'events/draft'), { status: 'draft' });
    await setDoc(doc(d, 'events/live'), { status: 'published' });
    for (const p of [
      'users/a',
      'walletCards/w',
      'autographs/x',
      'crmContacts/c',
      'matchIndex/a',
      'auditEvents/e',
      'sessions/s',
      'profiles/a',
      'aiDrafts/d',
    ])
      await setDoc(doc(d, p), { ownerUid: 'a', uid: 'a' });
  });
});
afterAll(() => env.cleanup());
const as = (u: string) => env.authenticatedContext(u).firestore();

describe('firestore rules', () => {
  it('members read their conversation; nobody else does', async () => {
    await assertSucceeds(getDocs(collection(as('a'), 'conversations/a_b/messages')));
    await assertFails(getDocs(collection(as('c'), 'conversations/a_b/messages')));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'conversations/a_b')));
  });
  it('nobody writes messages directly', () =>
    assertFails(setDoc(doc(as('a'), 'conversations/a_b/messages/2'), { from: 'a', body: 'x', at: '2' })));
  it('notifications are private', async () => {
    await assertSucceeds(getDocs(query(collection(as('a'), 'notifications'), where('uid', '==', 'a'))));
    await assertFails(getDocs(query(collection(as('b'), 'notifications'), where('uid', '==', 'a'))));
  });
  it('only published events are readable', async () => {
    const d = env.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(d, 'events/live')));
    await assertFails(getDoc(doc(d, 'events/draft')));
  });
  it.each([
    'users/a',
    'walletCards/w',
    'autographs/x',
    'crmContacts/c',
    'matchIndex/a',
    'auditEvents/e',
    'sessions/s',
    'profiles/a',
    'aiDrafts/d',
  ])('%s is closed even to its owner', async (p) => {
    await assertFails(getDoc(doc(as('a'), p)));
    await assertFails(setDoc(doc(as('a'), p), { x: 1 }));
  });
  it('a user cannot make themselves staff', () =>
    assertFails(updateDoc(doc(as('a'), 'users/a'), { staffRoles: ['super_admin'] })));
});
describe('storage rules', () =>
  it('closed to clients', async () => {
    const s = env.authenticatedContext('a').storage();
    await assertFails(uploadString(ref(s, 'media/x.jpg'), 'x'));
    await assertFails(getBytes(ref(s, 'media/x.jpg')));
  }));
