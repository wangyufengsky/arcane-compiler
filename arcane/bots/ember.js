globalThis.EmberBot = (() => {
  'use strict';
  const { distance, clamp, W, H } = ArcaneWorld;
  function repel(me, incoming) {
    // Put the center slightly off the incoming path, so the pulse deflects it sideways.
    return { type: 'field', kind: 'push', r: 2.65, ticks: 80, power: 42,
      x: clamp(me.x - 0.55, 0, W), y: clamp(me.y + (incoming.y < me.y ? 0.85 : -0.85), 0, H),
      label: '偏折脉冲' };
  }
  function program(reactive) {
    return () => {
      let ready = 0;
      return ({ me, foe, tick, time, orbs }) => {
        const actions = [], beat = tick % 180;
        const move = { x: 17.4 + 2.4 * Math.cos(1.4 * time) - me.x,
          y: 5 - 3.15 * Math.cos(time * 1.28) - me.y };
        const threat = orbs.find(o => o.owner !== me.id && distance(me, o) < 4.1 && o.vx > 0);
        if (reactive && threat && tick >= ready && me.mp >= 8) {
          actions.push(repel(me, threat));
          ready = tick + 144;
        }
        if (!reactive && beat === 0) {
          actions.push({ type: 'field', kind: 'friction', r: 2.6, ticks: 126, power: 2.4,
            x: clamp(foe.x + 1.05, 0, W), y: foe.y, label: '凝滞带' });
        }
        if (!reactive && beat === 58 && tick % 360 < 180)
          actions.push(repel(me, threat || foe));
        if (beat === 24 || beat === 115) {
          const lead = distance(me, foe) / 14;
          actions.push({ type: 'orb', energy: 14, label: '流萤',
            angle: Math.atan2(foe.y + lead * foe.vy - me.y, foe.x + lead * foe.vx - me.x) });
        }
        if (reactive && beat === 96 && me.mp > 20)
          actions.push({ type: 'boost', factor: 1.6, ticks: 42, label: '疾步' });
        if (tick % 240 === 120 && me.hp <= me.maxHP - 15 && me.mp >= 25)
          actions.push({ type: 'exchange', from: 'mp', amount: 10 });
        return { move, actions };
      };
    };
  }
  return { name: '烬羽', versions: [
    { name: '凝滞反击', description: '用高摩擦阻滞光弹，定时放出斥力脉冲。', program: program(false) },
    { name: '临界偏折', description: '等光弹接近再放斥力，穿插加速闪避。', program: program(true) }
  ] };
})();
