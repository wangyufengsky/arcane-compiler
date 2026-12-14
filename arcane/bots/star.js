// Handwritten demonstration. Programs only receive snapshots. No DOM or referee state.
globalThis.StarBot = (() => {
  'use strict';
  const { clamp, W, H } = ArcaneWorld;
  function well(foe, lead) {
    return { type: 'field', kind: 'pull', x: clamp(foe.x + foe.vx * lead, 1, W - 1),
      y: clamp(foe.y + foe.vy * lead, 1, H - 1), r: 3, ticks: 144, power: 32, label: '引力井' };
  }
  function cast(me, target, offset = 0) {
    const angle = Math.atan2(target.y - me.y, target.x - me.x);
    return { type: 'orb', angle: angle + offset, energy: 12, label: '弧光' };
  }
  function program(predict) {
    return () => {
      let anchor;
      return ({ me, foe, tick, time, fields }) => {
        const actions = [], cycle = tick % 216;
        const move = { x: 6.6 + 2.7 * Math.sin(1.5 * time) - me.x,
          y: 5 + 3.1 * Math.cos(time * 1.2) - me.y };
        if (me.mp < 14 && me.hp > 44 && tick % 60 === 0)
          actions.push({ type: 'exchange', from: 'hp', amount: 16 });
        if (cycle === 0) {
          anchor = well(foe, predict ? 0.36 : 0);
          actions.push(anchor);
        }
        if (predict && cycle === 18) {
          // Slow steering at the far lip, so ordinary movement cannot compensate as quickly.
          actions.push({ ...anchor, kind: 'inertia', power: 3.6, r: 2.4, ticks: 84, label: '滞空环' });
        }
        if (cycle === 0 || cycle === 93 || cycle === 162) {
          const pull = fields.find(f => f.owner === me.id && f.kind === 'pull');
          const aim = cycle === 0 ? anchor : pull && pull.end - tick > 40 ? pull :
            { x: foe.x + foe.vx * 0.46, y: foe.y + foe.vy * 0.46 };
          actions.push(cast(me, aim, cycle === 0 ? -0.066 : 0));
        }
        return { move, actions };
      };
    };
  }
  return { name: '星弦', versions: [
    { name: '引力牵引', description: '向对手脚下放引力井，偏角发射弧光。', program: program(false) },
    { name: '双环预判', description: '提前落井，再叠加高惯性，拖慢对手转身。', program: program(true) }
  ] };
})();
