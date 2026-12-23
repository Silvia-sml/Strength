import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isCount, isKg, makeMovement, remainingSeconds, validGif } from '../src/model.ts';

test('a movement copies the exercise title and ID but never the GIF', () => {
  const original = { id: 'exercise-1', title: 'Example exercise', gif: new Blob() };
  const movement = makeMovement(original, 3, 8);
  original.title = 'Renamed exercise';
  assert.equal(movement.title, 'Example exercise');
  assert.equal(movement.exerciseId, 'exercise-1');
  assert.equal(movement.targetReps, 8);
  assert.equal(new Set(movement.sets.map(s => s.id)).size, 3);
  assert.equal('gif' in movement, false);
});
test('rest countdown uses elapsed time and never goes negative', () => {
  assert.equal(remainingSeconds(90_000, 15_500), 75);
  assert.equal(remainingSeconds(90_000, 99_000), 0);
  assert.equal(remainingSeconds(null, 99_000), 0);
});
test('logging accepts decimal kg and positive whole reps', () => {
  assert.equal(isKg(12.5), true); assert.equal(isKg(-1), false); assert.equal(isKg(Infinity), false);
  assert.equal(isCount(8, 999), true); assert.equal(isCount(8.5, 999), false);
});
test('GIF validation rejects a mislabeled file', async () => {
  const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
  assert.equal(await validGif(new Blob([gif])), true);
  assert.equal(await validGif(new Blob(['not a GIF file'], { type: 'image/gif' })), false);
});
