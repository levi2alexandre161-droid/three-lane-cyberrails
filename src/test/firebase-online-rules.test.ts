import { beforeAll, beforeEach, afterAll, describe, it } from 'vitest';
import { initializeTestEnvironment, assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, setDoc, getDoc, updateDoc, writeBatch, collection, getDocs, query, where, deleteDoc } from 'firebase/firestore';
import { ref, set, update, get, serverTimestamp as realtimeTimestamp } from 'firebase/database';
import { DEFAULT_MAP } from '../lib/data';

const enabled = !!process.env['FIREBASE_DATABASE_EMULATOR_HOST'];
describe.skipIf(!enabled)('Firebase new social and room permissions (local emulators)', () => {
  let env: RulesTestEnvironment;
  const token = (id: string) => ({ email: `${id}@example.test`, email_verified: true });
  const context = (uid: string) => env.authenticatedContext(uid, token(uid));
  beforeAll(async () => {
    env = await initializeTestEnvironment({ projectId: 'demo-cyber-rails',
      database: { host:'127.0.0.1', port:9000, rules:readFileSync('firebase/database.rules.json','utf8') },
      firestore: { host:'127.0.0.1', port:8085, rules:readFileSync('firestore.rules','utf8') },
    });
  });
  beforeEach(async () => { await env.clearDatabase(); await env.clearFirestore(); });
  afterAll(async () => { await env?.cleanup(); });
  const seedSocial = async () => env.withSecurityRulesDisabled(async (admin) => {
    for (const uid of ['alice','bob']) {
      await setDoc(doc(admin.firestore(),'profiles',uid),{ display_name:uid, equipped_skin:'volt', best_time_ms:0 });
      await setDoc(doc(admin.firestore(),'socialProfiles',uid),{ uid,code:uid === 'alice' ? 'CR0001' : 'CR0002',name:uid,skin:'volt',best:0 });
      await setDoc(doc(admin.firestore(),'friendCodes',uid === 'alice' ? 'CR0001' : 'CR0002'),{uid});
    }
  });
  const seedRoom = async () => {
    const player = { name:'alice',skin:'volt',ready:false,connected:true };
    await assertSucceeds(set(ref(context('alice').database(),'duels/1234'),{ host:'alice',seed:42,map:DEFAULT_MAP,createdAt:realtimeTimestamp(),players:{alice:player} }));
  };
  it('creates a social profile and unique code without modifying existing profiles', async () => {
    await env.withSecurityRulesDisabled(async (admin) => { await setDoc(doc(admin.firestore(),'profiles','alice'),{ display_name:'alice',equipped_skin:'volt',best_time_ms:0 }); });
    const db=env.authenticatedContext('alice',{email_verified:false}).firestore();
    await assertSucceeds(getDoc(doc(db,'socialProfiles','alice')));
    await assertSucceeds(getDoc(doc(db,'friendCodes','CR0001')));
    const batch=writeBatch(db);
    batch.set(doc(db,'socialProfiles','alice'),{ uid:'alice',code:'CR0001',name:'alice',skin:'volt',best:0 });
    batch.set(doc(db,'friendCodes','CR0001'),{uid:'alice'});
    await assertSucceeds(batch.commit());
    await assertFails(getDoc(doc(context('bob').firestore(),'profiles','alice')));
    await assertFails(setDoc(doc(context('bob').firestore(),'friendCodes','CR0001'),{uid:'bob'}));
  });
  it('isolates casual times from official rewards and rejects impersonation', async () => {
    await seedSocial();
    const alice = context('alice').firestore();
    const target = doc(alice, 'offlineRanking', 'alice');
    const score = {display_name:'alice', best_time_ms:310000};
    await assertFails(setDoc(doc(context('bob').firestore(),'offlineRanking','alice'), score));
    await assertFails(setDoc(target, {...score, coins:100}));
    await assertFails(setDoc(target, {...score, display_name:'bob'}));
    await assertSucceeds(setDoc(target, score));
    await assertFails(updateDoc(target, {best_time_ms:100}));
    await assertSucceeds(updateDoc(target, {best_time_ms:320000}));
    await assertFails(updateDoc(doc(alice,'profiles','alice'),{best_time_ms:320000}));
  });
  it('only the recipient accepts a friendship request', async () => {
    await seedSocial();
    await assertSucceeds(setDoc(doc(context('alice').firestore(),'friendRequests','alice_bob'),{from:'alice',to:'bob',members:['alice','bob'],status:'pending'}));
    const db = context('bob').firestore();
    await assertSucceeds(getDocs(query(collection(db,'friendRequests'),where('members','array-contains','bob'))));
    await assertSucceeds(getDoc(doc(db,'socialProfiles','alice')));
    await assertFails(getDocs(collection(db,'friendCodes')));
    await assertFails(getDoc(doc(context('eve').firestore(),'socialProfiles','alice')));
    await assertFails(updateDoc(doc(context('alice').firestore(),'friendRequests','alice_bob'),{status:'accepted'}));
    await assertFails(getDoc(doc(context('eve').firestore(),'friendRequests','alice_bob')));
    await assertSucceeds(updateDoc(doc(context('bob').firestore(),'friendRequests','alice_bob'),{status:'accepted'}));
  });
  it('disallows invitations without an accepted friendship', async () => {
    await seedSocial();
    const { serverTimestamp } = await import('firebase/firestore');
    const invite={from:'alice',to:'bob',friendship:'alice_bob',code:'1234',createdAt:serverTimestamp()};
    await assertFails(setDoc(doc(context('alice').firestore(),'duelInvites','invite'),invite));
    await env.withSecurityRulesDisabled(async (admin) => { await setDoc(doc(admin.firestore(),'friendRequests','alice_bob'),{from:'alice',to:'bob',members:['alice','bob'],status:'accepted'}); });
    await assertSucceeds(setDoc(doc(context('alice').firestore(),'duelInvites','invite'),invite));
    const db = context('bob').firestore();
    await assertSucceeds(getDocs(query(collection(db,'duelInvites'),where('to','==','bob'))));
    await assertFails(deleteDoc(doc(context('eve').firestore(),'duelInvites','invite')));
    await assertSucceeds(deleteDoc(doc(db,'duelInvites','invite')));
  });
  it('denies visitors, unverified accounts and forged room results', async () => {
    await seedRoom();
    await assertFails(get(ref(env.unauthenticatedContext().database(),'duels/1234')));
    await assertFails(get(ref(env.authenticatedContext('eve',{email_verified:false}).database(),'duels/1234')));
    await assertFails(set(ref(context('alice').database(),'duels/9999'),{host:'alice',seed:42,map:DEFAULT_MAP,createdAt:realtimeTimestamp(),players:{alice:{name:'alice',skin:'volt',ready:false,connected:true}},result:{winner:'alice',bonus:1000,status:'paid'}}));
  });
  it('admits exactly one guest and only that guest can add their player', async () => {
    await seedRoom();
    await assertSucceeds(set(ref(context('bob').database(),'duels/1234/guest'),'bob'));
    await assertFails(set(ref(context('eve').database(),'duels/1234/guest'),'eve'));
    await assertSucceeds(set(ref(context('bob').database(),'duels/1234/players/bob'),{name:'bob',skin:'volt',ready:false,connected:true}));
    await assertFails(set(ref(context('eve').database(),'duels/1234/players/eve'),{name:'eve',skin:'volt',ready:false,connected:true}));
    await assertFails(update(ref(context('alice').database(),'duels/1234/map'),{speed_mul:5}));
  });
  it('starts only after both ready, and only the host can start', async () => {
    await seedRoom();
    await assertSucceeds(set(ref(context('bob').database(),'duels/1234/guest'),'bob'));
    await assertSucceeds(set(ref(context('bob').database(),'duels/1234/players/bob'),{name:'bob',skin:'volt',ready:false,connected:true}));
    await assertFails(set(ref(context('alice').database(),'duels/1234/startAt'),Date.now()+4000));
    await assertFails(update(ref(context('alice').database(),'duels/1234/players/bob'),{ready:true}));
    await assertSucceeds(update(ref(context('alice').database(),'duels/1234/players/alice'),{ready:true}));
    await assertSucceeds(update(ref(context('bob').database(),'duels/1234/players/bob'),{ready:true}));
    await assertFails(set(ref(context('bob').database(),'duels/1234/startAt'),Date.now()+4000));
    await assertSucceeds(set(ref(context('alice').database(),'duels/1234/startAt'),Date.now()+4000));
  });
  it('protects each state, prevents resurrection and refuses client prize writes', async () => {
    await seedRoom();
    await env.withSecurityRulesDisabled(async (admin) => { await set(ref(admin.database(),'duels/1234/startAt'),Date.now()-1000); });
    const state={lane:1,y:0,distance:10,score:500,mode:'run',finished:false};
    await assertSucceeds(set(ref(context('alice').database(),'duels/1234/states/alice'),state));
    await assertFails(set(ref(context('eve').database(),'duels/1234/states/alice'),state));
    await assertSucceeds(set(ref(context('alice').database(),'duels/1234/states/alice'),{...state,mode:'dead',finished:true}));
    await assertFails(set(ref(context('alice').database(),'duels/1234/states/alice'),state));
    await assertSucceeds(set(ref(context('alice').database(),'duels/1234/settlements/alice'),{runId:'aVerifiedRun'}));
    await assertFails(set(ref(context('alice').database(),'duels/1234/result'),{winner:'alice',bonus:1000,status:'paid'}));
  });
});
