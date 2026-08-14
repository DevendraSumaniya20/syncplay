import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateRoomCode, normalizeRoomCode } from './roomCode';

test('codes are 6 characters from the unambiguous alphabet', () => {
  for (let i = 0; i < 500; i += 1) {
    const code = generateRoomCode();
    assert.match(code, /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);
  }
});

test('codes exclude glyphs that get misread aloud', () => {
  const codes = Array.from({ length: 500 }, generateRoomCode).join('');
  for (const banned of ['0', '1', 'I', 'O', 'L']) {
    assert.equal(codes.includes(banned), false, `code alphabet leaked ${banned}`);
  }
});

test('codes are not trivially repeated', () => {
  const codes = new Set(Array.from({ length: 200 }, generateRoomCode));
  assert.ok(codes.size > 190, `expected near-unique codes, got ${codes.size}/200`);
});

test('normalize accepts what a user actually types', () => {
  assert.equal(normalizeRoomCode('  abc234 '), 'ABC234');
});
