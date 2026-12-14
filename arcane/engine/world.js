// Pure local referee. Classic scripts work on file:// as well as in Node.
globalThis.ArcaneWorld = (() => {
  'use strict';
  const HZ = 60, DT = 1 / HZ, W = 24, H = 10, SPEED = 3.6;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const within = (v, a, b) => Number.isFinite(v) && v >= a && v <= b;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const unit = (x, y) => {
    const d = Math.hypot(x, y);
    return d > 1e-9 && Number.isFinite(d) ? { x: x / d, y: y / d } : { x: 0, y: 0 };
  };
  const limits = Object.freeze({
    pull: [1, 56], push: [1, 56], friction: [0.08, 6], inertia: [0.2, 8]
  });
  Object.values(limits).forEach(Object.freeze);
  function quote(a) {
    if (!a || typeof a !== 'object') return Infinity;
    if (a.type === 'orb' && Number.isInteger(a.energy) && within(a.energy, 2, 32) &&
        Number.isFinite(a.angle)) return 1 + Math.ceil(a.energy * 0.55);
    if (a.type === 'boost' && within(a.factor, 1.1, 2.5) && within(a.ticks, 1, 180) &&
        Number.isInteger(a.ticks)) return Math.ceil(10 * (a.factor - 1) * a.ticks * DT);
    if (a.type !== 'field' || typeof a.kind !== 'string' || !Object.hasOwn(limits, a.kind) ||
        !within(a.x, 0, W) || !within(a.y, 0, H) || !within(a.r, 0.02, 6) ||
        !Number.isInteger(a.ticks) || !within(a.ticks, 1, 360) ||
        !within(a.power, ...limits[a.kind])) return Infinity;
    const weight = a.kind === 'pull' || a.kind === 'push'
      ? a.power / 32 : Math.abs(Math.log2(a.power)) / 2;
    return 1 + Math.ceil(0.36 * a.r ** 2 * a.ticks * DT * weight);
  }

  // Whole-unit inputs only. Round each credit down, and never consume the last HP.
  function exchange(p, from, amount) {
    if (!['hp', 'mp'].includes(from) || !Number.isSafeInteger(amount) || amount <= 0 ||
        amount > p[from] - (from === 'hp' ? 1 : 0)) return 0;
    const to = from === 'hp' ? 'mp' : 'hp';
    const room = (to === 'hp' ? p.maxHP : p.maxMP) - p[to];
    const credit = Math.min(Math.floor(room), Math.floor(amount / 2));
    if (credit <= 0) return 0;
    p[from] -= amount;
    p[to] += credit;
    return credit;
  }

  // Fraction of a segment spent in a circle. Also used in the relative frame
  // of two moving circles so a contact need not include either endpoint.
  function interval(x, y, dx, dy, r) {
    const a = dx * dx + dy * dy, b = x * dx + y * dy, c = x * x + y * y - r * r;
    if (a < 1e-16) return c <= 0 ? [0, 1] : null;
    const disc = b * b - a * c;
    if (disc < 0) return null;
    const root = Math.sqrt(disc);
    const enter = Math.max(0, (-b - root) / a), exit = Math.min(1, (-b + root) / a);
    return enter <= exit ? [enter, exit] : null;
  }

  function motion(body, fields, move, speed = SPEED) {
    const { x, y, vx, vy } = body;
    let ax = 0, ay = 0, drag = 1, inertia = 1;
    for (const f of fields) {
      const dx = f.x - x, dy = f.y - y;
      const span = interval(-dx, -dy, vx * DT, vy * DT, f.r);
      if (!span) continue;
      const share = span[1] - span[0];
      if (f.kind === 'friction') drag *= f.power ** share;
      if (f.kind === 'inertia') inertia *= f.power ** share;
      if (f.kind === 'pull' || f.kind === 'push') {
        const scale = (f.kind === 'pull' ? 1 : -1) * f.power * share /
          Math.max(0.25, Math.hypot(dx, dy));
        ax += dx * scale;
        ay += dy * scale;
      }
    }
    drag = clamp(drag, 0.05, 8);
    inertia = clamp(inertia, 0.15, 10);
    const moving = move && (move.x || move.y);
    // Free movement steers toward a target velocity. Releasing control
    // brakes the actor. Orbs coast, except in patches of elevated friction.
    const response = moving ? 7 / inertia : move ? 5 * drag : 1.7 * Math.max(0, drag - 1);
    const steer = 1 - Math.exp(-response * DT);
    const dir = moving ? unit(move.x, move.y) : { x: 0, y: 0 };
    let ux = vx + (dir.x * speed - vx) * steer + clamp(ax, -90, 90) * DT / inertia;
    let uy = vy + (dir.y * speed - vy) * steer + clamp(ay, -90, 90) * DT / inertia;
    const scale = Math.max(1, Math.hypot(ux, uy) / (move ? 12 : 26));
    ux /= scale;
    uy /= scale;
    return { x: x + ux * DT, y: y + uy * DT, vx: ux, vy: uy };
  }

  function bound(p) {
    if (p.x < p.r || p.x > W - p.r) p.vx = 0;
    if (p.y < p.r || p.y > H - p.r) p.vy = 0;
    p.x = clamp(p.x, p.r, W - p.r);
    p.y = clamp(p.y, p.r, H - p.r);
  }
  function separate(a, b) {
    const d = distance(a, b), overlap = a.r + b.r - d;
    if (overlap <= 0) return;
    const n = d ? unit(b.x - a.x, b.y - a.y) : { x: 1, y: 0 };
    const approach = Math.max(0, (a.vx - b.vx) * n.x + (a.vy - b.vy) * n.y);
    for (const [p, sign] of [[a, -1], [b, 1]]) {
      p.x += n.x * overlap * sign / 2;
      p.y += n.y * overlap * sign / 2;
      p.vx += n.x * approach * sign / 2;
      p.vy += n.y * approach * sign / 2;
      bound(p);
    }
    // Restore the other half of the separation if a wall blocked one side.
    const gap = Math.max(0, a.r + b.r - distance(a, b));
    if (gap > 1e-9) {
      a.x -= n.x * gap; a.y -= n.y * gap;
      bound(a);
      const rest = Math.max(0, a.r + b.r - distance(a, b));
      b.x += n.x * rest; b.y += n.y * rest;
      bound(b);
    }
  }
  function create(builds) {
    const players = builds.map(({ maxHP, maxMP }, id) => ({
      id, maxHP, maxMP, hp: maxHP, mp: maxMP, r: 0.46,
      x: id ? 19 : 5, y: id ? 4.3 : 5.7, vx: 0, vy: 0,
      boost: 1, boostEnd: 0, damage: 0, hits: 0, spent: 0, casts: 0
    }));
    return { tick: 0, nextId: 2, players, fields: [], orbs: [], events: [] };
  }
  const record = (w, type, owner, data) => w.events.push({ tick: w.tick, type, owner, ...data });
  function act(w, p, a) {
    const owner = p.id, label = typeof a?.label === 'string' ? a.label.slice(0, 24) : '';
    if (a?.type === 'exchange') {
      const credit = exchange(p, a.from, a.amount);
      if (credit) record(w, 'exchange', owner, { from: a.from, debit: a.amount, credit });
      return;
    }
    if (a?.type === 'split') {
      const i = w.orbs.findIndex(o => o.id === a.id && o.owner === owner);
      if (i < 0 || w.orbs[i].energy < 5 || !within(a.angle, 0.01, 1.5)) return;
      const [orb] = w.orbs.splice(i, 1);
      for (const sign of [-1, 1]) {
        const angle = Math.atan2(orb.vy, orb.vx) + a.angle * sign;
        const speed = Math.hypot(orb.vx, orb.vy);
        const energy = Math.floor((orb.energy - 1) / 2);
        w.orbs.push({ ...orb, id: w.nextId++, merge: false, energy,
          vx: speed * Math.cos(angle), vy: speed * Math.sin(angle) });
      }
      record(w, 'split', owner, { x: orb.x, y: orb.y, label, loss: 1 + (orb.energy % 2 === 0 ? 1 : 0) });
      return;
    }
    const cost = quote(a);
    if (p.mp < cost || (a.type === 'boost' && p.boostEnd > w.tick)) return;
    p.mp -= cost;
    p.spent += cost;
    p.casts++;
    const base = { owner, label, id: w.nextId++, start: w.tick };
    if (a.type === 'field') {
      w.fields.push({ ...base, x: a.x, y: a.y, kind: a.kind, r: a.r,
        power: a.power, end: w.tick + a.ticks, cost });
    } else if (a.type === 'orb') {
      w.orbs.push({ ...base, x: p.x, y: p.y, r: 0.17, energy: a.energy, merge: a.merge === true,
        vx: 11 * Math.cos(a.angle), vy: 11 * Math.sin(a.angle), end: w.tick + HZ * 4 });
    } else {
      p.boost = a.factor;
      p.boostEnd = w.tick + a.ticks;
    }
    record(w, a.type, owner, { cost, label, x: p.x, y: p.y, id: base.id });
  }

  function contacts(w, before) {
    const queue = [];
    // Trace the resolved segment, including both boundaries of a narrow field.
    // A consumed orb must not register later crossings in the same step.
    for (const body of [...w.players, ...w.orbs]) {
      const a = before.get(body.id);
      for (const f of w.fields) {
        const times = interval(a.x-f.x, a.y-f.y, body.x-a.x, body.y-a.y, f.r);
        if (!times || times[0] === times[1]) continue;
        if (times[0] > 0) queue.push({ orb: body, other: f, type: 'enter', t: times[0] });
        if (times[1] < 1) queue.push({ orb: body, other: f, type: 'exit', t: times[1] });
      }
    }
    function test(orb, other, type) {
      const a = before.get(orb.id), b = before.get(other.id);
      const dx = a.x - b.x, dy = a.y - b.y;
      const overlap = interval(dx, dy, orb.x - other.x - dx, orb.y - other.y - dy, orb.r + other.r);
      if (overlap) queue.push({ orb, other, type, t: overlap[0] });
    }
    w.orbs.forEach((o, i) => {
      test(o, w.players[1 - o.owner], 'hit');
      for (let j = 0; j < i; j++) {
        const b = w.orbs[j];
        if (o.owner !== b.owner) test(o, b, 'cancel');
        else if (o.merge && b.merge) test(o, b, 'merge');
      }
      if (o.x < 0 || o.x > W || o.y < 0 || o.y > H) {
        const a = before.get(o.id);
        const tx = (clamp(o.x, 0, W) - a.x) / (o.x - a.x || 1);
        const ty = (clamp(o.y, 0, H) - a.y) / (o.y - a.y || 1);
        queue.push({ orb: o, type: 'wall', t: Math.min(o.x === a.x ? 1 : tx, o.y === a.y ? 1 : ty) });
      }
    });
    queue.sort((a, b) => a.t - b.t);
    for (const { orb, other, type, t } of queue) {
      if (orb.energy === 0 || other?.energy === 0) continue;
      if (type === 'enter' || type === 'exit') {
        record(w, type, other.owner, { body: orb.id, field: other.id, t });
        continue;
      }
      const start = before.get(orb.id);
      const pos = { x: start.x + t * (orb.x - start.x), y: start.y + t * (orb.y - start.y) };
      const { owner, label } = orb;
      if (type === 'hit') {
        const damage = Math.min(orb.energy, other.hp);
        other.hp -= damage;
        w.players[owner].hits++;
        w.players[owner].damage += damage;
        record(w, type, owner, { ...pos, damage, label });
        orb.energy = 0;
      } else if (type === 'cancel') {
        const loss = Math.min(orb.energy, other.energy);
        orb.energy -= loss; other.energy -= loss;
        record(w, type, owner, { ...pos, loss: 2 * loss });
      } else if (type === 'merge') {
        other.energy += orb.energy - 1;
        other.end = Math.min(other.end, orb.end);
        orb.energy = 0;
        record(w, type, owner, { ...pos, loss: 1 });
      } else {
        record(w, type, owner, { ...pos, loss: orb.energy });
        orb.energy = 0;
      }
    }
  }

  function step(w, intents) {
    w.players.forEach((p, i) => {
      for (const a of intents[i]?.actions || []) act(w, p, a);
    });
    const before = new Map();
    for (const b of [...w.players, ...w.orbs]) {
      before.set(b.id, { x: b.x, y: b.y });
      const actor = b.id < 2, v = intents[b.id]?.move;
      const move = v && Number.isFinite(v.x) && Number.isFinite(v.y) ? v : { x: 0, y: 0 };
      Object.assign(b, motion(b, w.fields, actor ? move : null, actor ? SPEED * b.boost : undefined));
      if (actor) bound(b);
    }
    separate(...w.players);
    contacts(w, before);
    w.tick++;
    w.fields = w.fields.filter(f => w.tick < f.end);
    w.orbs = w.orbs.filter(o => {
      if (o.energy && w.tick >= o.end) record(w, 'expire', o.owner, { x: o.x, y: o.y, loss: o.energy });
      return o.energy && w.tick < o.end;
    });
    for (const p of w.players) {
      if (p.boostEnd <= w.tick) p.boost = 1;
      if (w.tick % 12 === 0) p.mp = Math.min(p.maxMP, p.mp + 1);
    }
    return w;
  }
  return Object.freeze({ HZ, DT, W, H, SPEED, limits, quote, exchange, distance, unit, clamp,
    interval, motion, bound, create, step });
})();
