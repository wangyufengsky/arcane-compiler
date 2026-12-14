globalThis.ArcaneLab = (() => {
  'use strict';
  const { create, step, HZ, quote, distance } = ArcaneWorld;
  const defaults = {
    pull:     { x: 12, y: 6.4, r: 3.6, power: 12, ticks: 180 },
    push:     { x: 12, y: 2,   r: 3.6, power: 10, ticks: 180 },
    friction: { x: 11, y: 5,   r: 4,   power: 0.1, ticks: 240 },
    inertia:  { x: 11, y: 5,   r: 4,   power: 6,   ticks: 240 }
  };
  const preset = kind => ({ type: 'field', kind, ...defaults[kind] });
  // A second, independently billed operation, with the original preset's strength.
  function layer(field) {
    const kind = { pull:'push', push:'pull', friction:'inertia', inertia:'friction' }[field.kind];
    const power = ['pull','push'].includes(kind) ? defaults[field.kind].power : defaults[kind].power;
    return { ...field, kind, power };
  }
  function run(field, stacked = false) {
    const walk = ['friction', 'inertia'].includes(field.kind);
    const extra = stacked ? layer(field) : null;
    const end = walk ? 240 : 144;
    function track(active) {
      const w = create(ArcaneMatch.lockBuilds([0, 40]));
      Object.assign(w.players[0], walk ? { x: 5, y: 7, vx: 3.6 } : { x: 3, y: 4 });
      Object.assign(w.players[1], walk ? { x: 22, y: 2 } : { x: 20, y: 7.5 });
      const actions = active ? [field] : [];
      if (active && extra) actions.push(extra);
      if (!walk) actions.push({ type: 'orb', angle: 0, energy: 12, label: '弧光' });
      const path = [], frames = [];
      let impact;
      function save() {
        const point = walk ? w.players[0] : w.orbs[0] || impact || w.players[0];
        path.push({ x: point.x, y: point.y });
        frames.push({ tick: w.tick, players: w.players.map(p => ({ ...p })),
          orbs: w.orbs.map(o => ({ ...o })), fields: w.fields.slice(), eventCount: w.events.length });
      }
      save();
      while (w.tick < end) {
        const move = walk && (w.tick < 90 ? { x: 1, y: 0 } : w.tick < 132 ? { x: 0, y: -1 } : null);
        step(w, [{ move, actions: w.tick ? [] : actions }, {}]);
        if (!walk && !impact) impact = w.events.find(e => ['hit','wall'].includes(e.type));
        save();
      }
      return { frames, events: w.events, path, impact, hit: w.players[0].hits > 0 };
    }
    const actual = track(true), reference = track(false);
    return { ...actual, reference, end, walk, field, extra, cost: quote(field) + (extra ? quote(extra) : 0),
      deviation: distance(actual.path[end], reference.path[end]), duration: end / HZ };
  }
  return Object.freeze({ preset, run, layer });
})();
