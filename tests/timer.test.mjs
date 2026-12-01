import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countdownAt, createCountdown, formatCountdown, remainingSeconds, restoreCountdown, toggleCountdown } from '../src/timer.ts';

test('pauses exact remaining time and preserves it across restart and resume', () => {
  const running = toggleCountdown(createCountdown(1), 1_000);
  const paused = toggleCountdown(running, 10_500);
  const restored = restoreCountdown(JSON.stringify(paused));
  assert.equal(restored.remainingMs, 50_500);
  assert.equal(formatCountdown(remainingSeconds(restored, 90_000)), '00:51');
  const resumed = toggleCountdown(restored, 100_000);
  assert.equal(resumed.deadline, 150_500);
  assert.equal(createCountdown(resumed.minutes).phase, 'ready');
});

test('expires on the deadline after an app restart or sleep and can run again', () => {
  const running = toggleCountdown(createCountdown(2), 100_000);
  assert.equal(countdownAt(running, 219_999), running);
  const finished = countdownAt(restoreCountdown(JSON.stringify(running)), 300_000);
  assert.equal(finished.phase, 'finished');
  assert.equal(remainingSeconds(finished, 300_000), 0);
  assert.equal(countdownAt(finished, 400_000), finished);
  assert.equal(toggleCountdown(finished, 400_000).deadline, 520_000);
});

test('falls back for malformed saved state and caps the timer duration', () => {
  assert.deepEqual(restoreCountdown('{'), createCountdown());
  assert.deepEqual(restoreCountdown('null'), createCountdown());
  assert.equal(createCountdown(500).minutes, 180);
  assert.equal(createCountdown(-1).minutes, 1);
});
