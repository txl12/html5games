// World units are metres. Both the local mode and the server run at 60 Hz.
const DT = 1 / 60;
const SLACK = 4.3;
const REELED = 1.1;
const GRAVITY = 28;
const SPEED = 5.3;

const course = [
  // x, resting surface y, width, type
  [0, 0, 7, 'start'],
  [6.1, 0.45, 3],
  [10, 1.1, 2.65],
  [14, 1.8, 2.35],
  [18.2, 1.95, 4.1, 'camp'],
  [22.7, 1.6, 2.55],
  [27, 2.5, 2.8, 'lift'],
  [31.2, 3.4, 2.15],
  [35.6, 3.2, 4.35, 'camp'],
  [40.5, 3.85, 2.75],
  [44.9, 4.28, 2.35, 'lift'],
  [49.1, 5.16, 2.05],
  [53.9, 5.8, 5.1, 'finish'],
];

// The last two optional pickups reward jumping from the top of a lift.
const trail = [
  [4.35, 2.65], [12, 4.1], [20.85, 4.4],
  [29.15, 6.25], [38.1, 6.05], [47.15, 8.25],
];

function team(s) {
  const platform = s.platforms[s.checkpoint];
  return [-1, 1].map(offset => ({
    x: platform.x + offset, y: platform.y, vx: 0, vy: 0, face: 1,
    ground: true, floor: s.checkpoint, pulling: false,
    coyote: 7, buffer: 0, held: false,
  }));
}

export function createGame() {
  const s = {
    platforms: course.map(([x, y, w, kind = 'normal']) => ({x, y, w, kind})),
    checkpoint: 0, deaths: 0, won: false, time: 0, length: SLACK,
    stars: trail.map(([x, y]) => ({x, y, taken: false})),
  };
  s.players = team(s);
  return s;
}

export function respawn(s) {
  if (s.won) return;
  s.deaths++;
  s.length = SLACK;
  s.players = team(s);
}

function approach(value, target, amount) {
  return value + Math.max(-amount, Math.min(amount, target - value));
}

function over(p, platform) {
  return Math.abs(p.x - platform.x) <= platform.w / 2 + 0.16;
}

function detach(p) {
  p.ground = false;
  p.floor = -1;
}

function move(p, keys, platforms) {
  const dir = ((keys >> 1) & 1) - (keys & 1);
  p.pulling = !!(keys & 8);
  if (dir) p.face = dir;
  p.buffer = (keys & 4) && !p.held ? 9 : Math.max(0, p.buffer - 1);
  p.held = !!(keys & 4);
  p.coyote = p.ground ? 7 : Math.max(0, p.coyote - 1);
  if (p.buffer && p.coyote) {
    detach(p);
    p.buffer = p.coyote = 0;
    p.vy = 11.6;
  }
  if (p.pulling && p.ground) {
    p.vx = 0;
  } else {
    const acceleration = p.ground ? (dir ? 56 : 70) : (dir ? 36 : 30);
    p.vx = approach(p.vx, dir * SPEED, acceleration * DT);
  }
  p.x += p.vx * DT;
  if (p.ground && !over(p, platforms[p.floor])) detach(p);
  if (!p.ground) {
    p.vy -= GRAVITY * DT;
    p.y += p.vy * DT;
  }
}

// One-way surfaces let a hanging partner climb back through the grass lip.
// Test relative crossings so even a rising lift can catch a falling player.
function land(p, before, platforms, lifts) {
  if (p.ground) return;
  for (let i = 0; i < platforms.length; i++) {
    const tile = platforms[i];
    if (p.y > tile.y || before < tile.y - (lifts[i] || 0) || !over(p, tile)) continue;
    p.ground = true;
    p.floor = i;
    p.y = tile.y;
    p.vy = 0;
    return;
  }
}

function rescue(anchor, climber) {
  // Once the hanging player reaches the ledge, give them a little lift to
  // crest it. This also works when only the suspended player holds "reel".
  if (!anchor.ground || climber.ground || climber.y >= anchor.y) return;
  climber.vy = Math.max(climber.vy, 6.6);
  climber.vx = Math.max(-6, Math.min(6, (anchor.x - climber.x) * 6));
}

function tether(a, b, length) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  if (d <= length) return;
  // A planted foot supports the other player's weight. A taut rope can
  // still tug a walking partner across a flat surface.
  const wa = a.ground && (a.pulling || !b.ground) ? 0 : 1;
  const wb = b.ground && (b.pulling || !a.ground) ? 0 : 1;
  const nx = dx / d, ny = dy / d;
  const denom = (wa + wb) * nx * nx +
    ((a.ground ? 0 : wa) + (b.ground ? 0 : wb)) * ny * ny;
  if (denom < 1e-6) return;
  const correction = Math.min((d - length) / denom, 0.14);
  const separating = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  const impulse = Math.max(0, separating) / denom;
  a.x += wa * nx * correction;
  b.x -= wb * nx * correction;
  a.vx += wa * nx * impulse;
  b.vx -= wb * nx * impulse;
  if (!a.ground) {
    a.y += wa * ny * correction;
    a.vy += wa * ny * impulse;
  }
  if (!b.ground) {
    b.y -= wb * ny * correction;
    b.vy -= wb * ny * impulse;
  }
}

export function step(s, inputs) {
  if (s.won) return;
  s.time += DT;
  const [a, b] = s.players;
  const tiles = s.platforms;
  const lifts = {};
  for (const i of [6, 10]) {
    const y = course[i][1] + (i === 6
      ? 0.72 * Math.sin(1.72 * s.time)
      : 1.07 * Math.sin(1.95 * s.time));
    lifts[i] = y - tiles[i].y;
    tiles[i].y = y;
  }
  const ay = a.y, by = b.y;
  for (let i = 0; i < 2; i++) {
    const p = s.players[i];
    if (p.ground) p.y = tiles[p.floor].y;
    move(p, inputs[i], tiles);
    land(p, i ? by : ay, tiles, lifts);
  }
  if (a.ground && a.floor === b.floor && Math.abs(b.x - a.x) < 0.72) {
    // Separate the silhouettes after a rescue, without shoving anyone off.
    const tile = tiles[a.floor];
    const bound = tile.w / 2 - 0.36;
    const centre = Math.max(tile.x - bound, Math.min(tile.x + bound, (a.x + b.x) / 2));
    const side = a.x < b.x ? 1 : -1;
    a.x = centre - side * 0.36;
    b.x = centre + side * 0.36;
  }
  const pulling = a.pulling || b.pulling;
  const locked = a.ground && b.ground && a.pulling && b.pulling;
  const target = locked ? Math.min(SLACK, Math.hypot(a.x - b.x, a.y - b.y)) : REELED;
  s.length = approach(s.length, pulling ? target : SLACK, (pulling ? 5 : 7) * DT);
  if (pulling) {
    rescue(a, b);
    rescue(b, a);
  }
  tether(a, b, s.length);
  for (let i = 0; i < 2; i++) {
    const p = s.players[i];
    if (p.ground && !over(p, tiles[p.floor])) detach(p);
    land(p, i ? by : ay, tiles, lifts);
    for (const star of s.stars) {
      if (!star.taken && Math.hypot(p.x - star.x, p.y + 0.67 - star.y) < 0.83) {
        star.taken = true;
      }
    }
  }
  if (a.ground && a.floor === b.floor) {
    const kind = tiles[a.floor].kind;
    if (kind === 'camp') s.checkpoint = Math.max(s.checkpoint, a.floor);
    if (kind === 'finish') s.won = true;
  }
  if (Math.max(a.y, b.y) < tiles[s.checkpoint].y - 4.5) respawn(s);
}
