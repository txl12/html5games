import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, step, respawn} from '../public/physics.js';

const RIGHT = 2, JUMP = 4, REEL = 8;

function run(s, frames, a = 0, b = a) {
  for (let i = 0; i < frames; i++) step(s, [a, b]);
}

test('both players can collect every star, activate both camps and finish using only controls', () => {
  const s = createGame();
  const [a, b] = s.players;
  const centre = () => (a.x + b.x) / 2;
  run(s, 14, RIGHT, 0); // start shoulder to shoulder
  run(s, 8);
  for (let i = 1; i < s.platforms.length; i++) {
    const tile = s.platforms[i], prev = s.platforms[i - 1];
    if (prev.kind === 'lift') {
      for (let k = 0; k < 240 && prev.y < (i === 7 ? 3.1 : 5.18); k++) run(s, 1);
    }
    for (let k = 0; k < 60 && centre() < tile.x - 3.8; k++) run(s, 1, RIGHT);
    run(s, 1, JUMP | RIGHT);
    for (let k = 0; k < 100 && (!a.ground || !b.ground); k++) {
      run(s, 1, centre() < tile.x - 0.38 ? RIGHT : 0);
    }
    run(s, 10);
    assert.equal(a.floor, i);
    assert.equal(b.floor, i);
    assert.equal(s.deaths, 0);
    if (tile.kind === 'camp') assert.equal(s.checkpoint, i);
    assert.equal(s.won, tile.kind === 'finish');
  }
  assert.ok(s.stars.every(star => star.taken));
  const finish = s.time;
  run(s, 10, RIGHT);
  assert.equal(s.time, finish);
});

test('a steady teammate can rescue a dangling partner and vice versa', () => {
  for (const rescuer of [0, 1]) {
    const s = createGame();
    run(s, 31, RIGHT);
    run(s, 180);
    const [a, b] = s.players;
    assert.ok(a.ground && !b.ground && b.y < -3);
    assert.ok(Math.hypot(b.x - a.x, b.y - a.y) <= s.length + 0.001);
    run(s, 90, rescuer === 0 ? REEL : 0, rescuer === 1 ? REEL : 0);
    assert.ok(a.ground && b.ground);
    assert.equal(s.deaths, 0);
  }
});

test('jump grace period, landing buffer, and no repeated jumps from holding', () => {
  const s = createGame();
  run(s, 35, RIGHT);
  assert.ok(!s.players[1].ground);
  run(s, 1, 0, JUMP);
  assert.ok(s.players[1].vy > 0);
  const t = createGame();
  run(t, 1, JUMP);
  run(t, 44);
  assert.ok(t.players[0].vy < 0);
  run(t, 7, JUMP);
  assert.ok(t.players[0].vy > 0);
  run(t, 60, JUMP);
  assert.ok(t.players.every(p => p.ground));
});

test('team fall returns both to camp, preserving their shared collectibles', () => {
  const s = createGame();
  s.checkpoint = 4;
  s.stars[2].taken = true;
  respawn(s);
  run(s, 41, RIGHT);
  run(s, 160);
  assert.equal(s.deaths, 2);
  assert.ok(s.players.every(p => p.floor === 4));
  assert.ok(s.stars[2].taken);
});

test('a JSON snapshot is sufficient for deterministic replay', () => {
  const s = createGame();
  run(s, 36, RIGHT, JUMP | RIGHT);
  const copy = JSON.parse(JSON.stringify(s));
  for (let i = 0; i < 120; i++) {
    const keys = [i % 16, (i * 5) % 16];
    step(s, keys);
    step(copy, keys);
  }
  assert.deepEqual(s, copy);
});
