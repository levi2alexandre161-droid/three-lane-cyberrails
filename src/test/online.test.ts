import { describe, expect, it } from 'vitest';
import { countdown, duelResult, normalizeFriendCode, pairId, validFriendCode, validRoomCode, DUEL_BONUS, SYNC_MS } from '../game/online/rules';
describe('friend and duel rules', () => {
  it('accepts the six-character friend code and removes display prefix', () => {
    expect(normalizeFriendCode(' #cr8492 ')).toBe('CR8492');
    expect(validFriendCode('#CR8492')).toBe(true);
    expect(validFriendCode('CR849')).toBe(false);
    expect(validFriendCode('CR/492')).toBe(false);
  });
  it('only accepts four-digit room codes', () => {
    expect(validRoomCode('1234')).toBe(true);
    expect(validRoomCode('123')).toBe(false);
    expect(validRoomCode('ABCD')).toBe(false);
  });
  it('uses one friendship pair for either direction', () => {
    expect(pairId('alice','bob')).toBe(pairId('bob','alice'));
    expect(pairId('alice','bob')).not.toBe(pairId('alice','carol'));
  });
  it('counts down from the same shared start time', () => {
    expect(countdown(10000, 7000)).toBe(3);
    expect(countdown(10000, 8000)).toBe(2);
    expect(countdown(10000, 9000)).toBe(1);
    expect(countdown(10000, 10000)).toBe(0);
    expect(countdown(10000, 11000)).toBe(0);
  });
  it('waits for both collisions before declaring a result', () => {
    expect(duelResult(12000,10000,false)).toBe('waiting');
    expect(duelResult(12000,10000,true)).toBe('win');
    expect(duelResult(10000,12000,true)).toBe('loss');
    expect(duelResult(10000,10000,true)).toBe('draw');
  });
  it('records the owner bonus without awarding it client-side', () => { expect(DUEL_BONUS).toBe(1000); });
  it('limits movement updates to 80ms', () => { expect(SYNC_MS).toBe(80); });
});
