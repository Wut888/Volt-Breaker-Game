import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addLeaderboardEntry,
  MAX_LEADERBOARD_ENTRIES,
  qualifiesForLeaderboard,
  SEED_LEADERBOARD,
  validatePlayerName,
} from './leaderboard';

test('validatePlayerName rejects empty strings and sanitizes valid callsigns', () => {
  const empty = validatePlayerName('   ');
  assert.equal(empty.valid, false);
  assert.ok(empty.error !== null);

  const ok = validatePlayerName('  ace_99 ');
  assert.equal(ok.valid, true);
  assert.equal(ok.cleaned, 'ACE_99');
  assert.equal(ok.error, null);
});

test('addLeaderboardEntry sorts descending and caps at top 10 entries', () => {
  let entries = [...SEED_LEADERBOARD];
  for (let i = 0; i < 10; i++) {
    const res = addLeaderboardEntry(entries, `P${i}`, 5000 + i * 3000, 2 + (i % 5), '2026-12-14');
    assert.equal(res.error, null);
    entries = res.entries;
  }

  assert.equal(entries.length, MAX_LEADERBOARD_ENTRIES);
  assert.equal(entries[0].score, 32000);
  for (let i = 1; i < entries.length; i++) {
    assert.ok(entries[i - 1].score >= entries[i].score);
  }

  assert.equal(qualifiesForLeaderboard(100, entries), false);
  assert.equal(qualifiesForLeaderboard(99999, entries), true);
});

test('addLeaderboardEntry rejects empty callsign without mutating list', () => {
  const res = addLeaderboardEntry(SEED_LEADERBOARD, '', 50000, 5);
  assert.equal(res.added, null);
  assert.ok(res.error !== null);
  assert.equal(res.entries.length, SEED_LEADERBOARD.length);
});
