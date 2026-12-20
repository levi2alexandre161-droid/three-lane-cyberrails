import { describe, expect, it } from 'vitest';
import { validateSettlement } from '../../firebase/functions/settlement.js';
import { rewardFor } from '../game/sim/reward';
const room = () => ({ host: 'alice', guest: 'bob', startAt: 100000,
  players: { alice: { connected: true }, bob: { connected: true } },
  states: { alice: { finished: true, mode: 'dead', score: 12000 }, bob: { finished: true, mode: 'dead', score: 10000 } },
});
const entries = () => [
  { uid: 'alice', runId: 'runA', run: { user_id: 'alice', duration_ms: 12000, startedMs: 100500, finishedMs: 112500, reward: rewardFor(12000) } },
  { uid: 'bob', runId: 'runB', run: { user_id: 'bob', duration_ms: 10000, startedMs: 100500, finishedMs: 110500, reward: rewardFor(10000) } },
];
describe('trusted duel prize validation', () => {
  it('awards the owner-selected 1000 coins to the longer verified run', () => {
    expect(validateSettlement(room(), entries())).toEqual({ winner:'alice', bonus:1000, status:'paid' });
  });
  it('rejects a score not matching the saved run', () => {
    const forged = room(); forged.states.alice.score = 12001;
    expect(validateSettlement(forged, entries())).toBeNull();
  });
  it('rejects another player run and an old run', () => {
    const forged = entries(); forged[0]!.run.user_id = 'bob';
    expect(validateSettlement(room(), forged)).toBeNull();
    const old = entries(); old[0]!.run.startedMs = 80000;
    expect(validateSettlement(room(), old)).toBeNull();
  });
  it('rejects reused run ids within the same duel', () => {
    const reused = entries(); reused[1]!.runId = 'runA';
    expect(validateSettlement(room(), reused)).toBeNull();
  });
  it('requires both players to finish and stay connected', () => {
    const unfinished = room(); unfinished.states.bob.finished = false;
    expect(validateSettlement(unfinished, entries())).toBeNull();
    const disconnected = room(); disconnected.players.bob.connected = false;
    expect(validateSettlement(disconnected, entries())).toBeNull();
  });
  it('ties pay neither player', () => {
    const tied = room(); tied.states.alice.score = 10000;
    const runs = entries(); runs[0]!.run.duration_ms = 10000; runs[0]!.run.reward = rewardFor(10000);
    expect(validateSettlement(tied, runs)).toEqual({ winner:'', bonus:0, status:'draw' });
  });
  it('checks the saved normal reward and real elapsed time', () => {
    const forged = entries(); forged[0]!.run.reward = 99999;
    expect(validateSettlement(room(), forged)).toBeNull();
    const tooShort = entries(); tooShort[0]!.run.finishedMs = 100501;
    expect(validateSettlement(room(), tooShort)).toBeNull();
  });
});
