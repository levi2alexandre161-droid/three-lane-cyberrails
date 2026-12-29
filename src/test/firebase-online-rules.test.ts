import { beforeAll, beforeEach, afterAll, describe, it } from 'vitest';
import { initializeTestEnvironment, assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, setDoc, getDoc, updateDoc, writeBatch, collection, getDocs, query, where, deleteDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { ref, set, update, get, serverTimestamp as realtimeTimestamp } from 'firebase/database';
import { DEFAULT_MAP } from '../lib/data';
import { christmasOpen } from '../game/christmas';
import { CREATOR_EMAIL, CREATOR_UID } from '../game/creator';
import { expect } from 'vitest';

const enabled = !!process.env['FIREBASE_DATABASE_EMULATOR_HOST'];
describe.skipIf(!enabled)('Firebase new social and room permissions (local emulators)', () => {
  let env: RulesTestEnvironment;
  const token = (id: string) => ({ email: `${id}@example.test`, email_verified: true });
  const context = (uid: string) => env.authenticatedContext(uid, token(uid));
  beforeAll(async () => {
    const firestorePort = Number(process.env["FIRESTORE_EMULATOR_HOST"]?.split(":").at(-1) ?? 8085);
    const databasePort = Number(process.env["FIREBASE_DATABASE_EMULATOR_HOST"]?.split(":").at(-1) ?? 9000);
    env = await initializeTestEnvironment({ projectId: 'demo-cyber-rails',
      database: { host:'127.0.0.1', port:databasePort, rules:readFileSync('firebase/database.rules.json','utf8') },
      firestore: { host:'127.0.0.1', port:firestorePort, rules:readFileSync('firestore.rules','utf8') },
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
  it("allows each player to advertise the shared course before the race and freezes the version", async () => {
    await seedRoom();
    const alice = context("alice").database();
    const bob = context("bob").database();
    const host = ref(alice, "duels/1234/players/alice/courseVersion");
    await assertFails(set(ref(bob, "duels/1234/players/alice/courseVersion"), 2));
    await assertFails(set(host, 3));
    await assertSucceeds(set(host, 2));
    await assertFails(set(host, null));
    await assertSucceeds(set(ref(bob, "duels/1234/guest"), "bob"));
    await assertSucceeds(set(ref(bob, "duels/1234/players/bob"), {
      name: "Bob", skin: "corredor", ready: false, connected: true,
    }));
    await env.withSecurityRulesDisabled(async admin => {
      await set(ref(admin.database(), "duels/1234/startAt"), Date.now() + 3000);
    });
    await assertFails(set(ref(bob, "duels/1234/players/bob/courseVersion"), 2));
  });
  const seedWinterAccount = (elapsed: number) => env.withSecurityRulesDisabled(async (admin) => {
    const db = admin.firestore();
    await setDoc(doc(db, "profiles", "alice"), {
      display_name: "Alice", email: token("alice").email,
      coins: 0, best_time_ms: 0, runs_count: 0, equipped_skin: "corredor", equipped_map: "natal",
      equipped_trail: null, owned_skins: ["corredor"], owned_maps: [], last_run: null, last_code: null,
      created_at: Timestamp.now(), christmas_tokens: 100,
    });
    await setDoc(doc(db, "maps", "natal"), { ...DEFAULT_MAP, name: "Natal", published: true });
    await setDoc(doc(db, "active_christmas_runs", "alice"), { run: "winter" });
    await setDoc(doc(db, "runs", "winter"), {
      user_id: "alice", started_at: Timestamp.fromMillis(Date.now() - elapsed),
      finished_at: null, duration_ms: null, reward: null, christmas_map: "natal",
    });
  });

  it("limits delegated codes to the permitted cosmetics and ten audited packages per day", async () => {
    await seedWinterAccount(0);
    const alice = context("alice").firestore();
    const creator = env.authenticatedContext(CREATOR_UID, { email: CREATOR_EMAIL, email_verified: true }).firestore();
    const role = doc(creator, "promoters", "alice");
    await assertFails(setDoc(doc(alice, "promoters", "alice"), { isAdmin: true }));
    await assertSucceeds(setDoc(role, { isAdmin: true }));
    const packageCode = (id: string, count: number, skins: string[], maxUses = 50) => {
      const batch = writeBatch(alice);
      const day = Math.floor((Date.now() - 10800000) / 86400000);
      batch.set(doc(alice, "promoter_code_quotas", "alice"), { code: id, count, day, at: serverTimestamp() });
      batch.set(doc(alice, "promoter_code_audit", id), { uid: "alice", at: serverTimestamp() });
      batch.set(doc(alice, "codes", id), {
        created_by: "alice", created_at: serverTimestamp(), reward_coins: 0, reward_map: null,
        reward_skin: null, reward_skins: skins, reward_capes: ["glacial"], reward_trails: ["flame"],
        active: true, uses: 0, max_uses: maxUses, expires_at: null,
      });
      return batch.commit();
    };
    await assertFails(packageCode("MYTHIC", 1, ["ben-10"]));
    await assertFails(packageCode("FOUR", 1, ["kage", "frost"]));
    await assertFails(packageCode("OVER50", 1, ["kage"], 51));
    await assertSucceeds(packageCode("FIRST", 1, ["kage"]));
    await assertFails(updateDoc(doc(alice, "codes", "FIRST"), { max_uses: 100 }));
    await assertFails(updateDoc(doc(alice, "profiles", "alice"), { coins: 900 }));
    await assertSucceeds(packageCode("SECOND", 2, ["frost"]));
    for (let n=3; n<=10; n++) await assertSucceeds(packageCode("PACK"+n, n, ["frost"]));
    await assertFails(packageCode("ELEVENTH", 11, ["frost"]));
    await assertSucceeds(setDoc(role, { isAdmin: false }));
    await assertFails(setDoc(doc(alice, "promoter_live", "alice"), { name: "Alice", message: "Live", at: serverTimestamp() }));
  });

  it("verifies the Christmas map on new receipts and requires the active receipt", async () => {
    await seedWinterAccount(0);
    const db = context("alice").firestore();
    const start = (id: string, map: string) => {
      const batch = writeBatch(db);
      batch.set(doc(db, "runs", id), {
        user_id: "alice", started_at: serverTimestamp(), finished_at: null, duration_ms: null, reward: null,
        christmas_map: map,
      });
      batch.set(doc(db, "active_christmas_runs", "alice"), { run: id });
      return batch.commit();
    };
    await assertFails(start("fake", "station"));
    await assertSucceeds(start("next", "natal"));
  });

  it("credits a timer milestone once and rejects early or superseded claims", async () => {
    await seedWinterAccount(22000);
    const db = context("alice").firestore();
    const claim = (count: number) => {
      const batch = writeBatch(db);
      batch.update(doc(db, "runs", "winter"), { tokens: count });
      batch.update(doc(db, "profiles", "alice"), {
        christmas_tokens: 100 + count, last_gift: { run: "winter", at: serverTimestamp() },
      });
      return batch.commit();
    };
    await assertFails(claim(2));
    await assertSucceeds(claim(1));
    await assertFails(claim(1));
    await env.withSecurityRulesDisabled(async admin => {
      await updateDoc(doc(admin.firestore(), "runs", "winter"), { started_at: Timestamp.fromMillis(Date.now() - 45000) });
      await setDoc(doc(admin.firestore(), "active_christmas_runs", "alice"), { run: "another" });
    });
    await assertFails(claim(2));
    expect((await getDoc(doc(db, "profiles", "alice"))).data()?.["christmas_tokens"]).toBe(101);
  });

  it("enforces the event purchase date, prices and insignia ownership", async () => {
    await seedWinterAccount(0);
    const db = context("alice").firestore();
    const profile = doc(db, "profiles", "alice");
    await assertFails(updateDoc(profile, { owned_capes: ["rena"], christmas_tokens: 99 }));
    const buy = updateDoc(profile, { owned_capes: ["rena"], christmas_tokens: 65 });
    if (christmasOpen(Date.now())) {
      await assertSucceeds(buy);
      await assertSucceeds(updateDoc(profile, { equipped_cape: "rena" }));
    } else {
      await assertFails(buy);
    }
    await assertFails(updateDoc(profile, { equipped_badge: "estrela" }));
    await assertFails(updateDoc(profile, { owned_holiday_badges: ["estrela"] }));
    await assertFails(updateDoc(profile, { equipped_badge: "dono" }));
    const creator = env.authenticatedContext(CREATOR_UID, { email: CREATOR_EMAIL, email_verified: true }).firestore();
    await assertFails(setDoc(doc(db, "player_badges", "alice"), { badges: ["verified"] }));
    await assertSucceeds(setDoc(doc(creator, "player_badges", "alice"), { badges: ["verified"] }));
    const equip = writeBatch(db);
    equip.update(profile, { equipped_badge: "verified" });
    equip.set(doc(db, "badge_display", "alice"), { equipped: "verified", purchased: false });
    await assertSucceeds(equip.commit());
    await assertFails(setDoc(doc(db, "badge_display", "alice"), { equipped: "estrela", purchased: true }));
  });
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
  it("freezes the map vote at the start and requires two votes to replace the room map", async () => {
    const alice = context("alice").database(), bob = context("bob").database(), eve = context("eve").database();
    await assertSucceeds(set(ref(alice, "duels/1234"), {
      host: "alice", seed: 42, map: { ...DEFAULT_MAP, id: "other", name: "Outra estação" },
      createdAt: realtimeTimestamp(), players: { alice: { name:"alice",skin:"volt",ready:false,connected:true } },
    }));
    await assertSucceeds(set(ref(bob, "duels/1234/guest"), "bob"));
    await assertSucceeds(set(ref(bob, "duels/1234/players/bob"), { name:"bob",skin:"volt",ready:false,connected:true }));
    await assertFails(set(ref(eve, "duels/1234/mapVotes/bob"), "central"));
    await assertSucceeds(set(ref(alice, "duels/1234/mapVotes/alice"), "central"));
    await assertFails(update(ref(alice, "duels/1234"), { map: DEFAULT_MAP, startAt: Date.now() + 4000 }));
    await assertSucceeds(set(ref(bob, "duels/1234/mapVotes/bob"), "central"));
    await assertSucceeds(update(ref(alice, "duels/1234/players/alice"), { ready: true }));
    await assertSucceeds(update(ref(bob, "duels/1234/players/bob"), { ready: true }));
    await assertFails(set(ref(bob, "duels/1234/mapVotes/bob"), "room"));
    await assertSucceeds(update(ref(alice, "duels/1234"), { map: DEFAULT_MAP, startAt: Date.now() + 4000 }));
    expect((await get(ref(bob, "duels/1234/map/id"))).val()).toBe(DEFAULT_MAP.id);
  });
  it("gates spectator frames by both players' approval and a server-enforced delay", async () => {
    const alice = context("alice").database(), bob = context("bob").database(), eve = context("eve").database();
    await assertFails(set(ref(alice, "duels/9999"), {
      host: "alice", seed: 42, map: DEFAULT_MAP, createdAt: realtimeTimestamp(),
      players: { alice: { name: "alice", skin: "volt", ready: false, connected: true } },
      spectateConsent: { bob: true },
    }));
    await seedRoom();
    await assertSucceeds(set(ref(bob, "duels/1234/guest"), "bob"));
    await assertSucceeds(set(ref(bob, "duels/1234/players/bob"), { name:"bob",skin:"volt",ready:false,connected:true }));
    await assertFails(set(ref(eve, "duels/1234/spectateConsent/alice"), true));
    await assertSucceeds(set(ref(alice, "duels/1234/spectateConsent/alice"), true));
    const entry = { at: realtimeTimestamp(), lane: 1, score: 6000, mode: "run" };
    await assertFails(set(ref(alice, "duelSpectators/1234/1/host"), entry));
    await assertSucceeds(set(ref(bob, "duels/1234/spectateConsent/bob"), true));
    await env.withSecurityRulesDisabled(async admin => {
      await set(ref(admin.database(), "duels/1234/startAt"), Date.now() - 20000);
    });
    await assertFails(get(ref(eve, "duels/1234")));
    await assertSucceeds(get(ref(alice, "duels/1234")));
    await assertFails(set(ref(bob, "duelSpectators/1234/1/host"), entry));
    await assertSucceeds(set(ref(alice, "duelSpectators/1234/1/host"), entry));
    await assertFails(get(ref(eve, "duelSpectators/1234/1/host")));
    await env.withSecurityRulesDisabled(async admin => {
      await update(ref(admin.database(), "duelSpectators/1234/1/host"), { at: Date.now() - 12000 });
    });
    await assertSucceeds(get(ref(eve, "duelSpectators/1234/1/host")));
  });
});
