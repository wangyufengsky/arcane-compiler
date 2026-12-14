globalThis.ArcaneMatch = (() => {
  'use strict';
  const { HZ, create, step } = ArcaneWorld;
  const POINTS = 60, BASE = 80, SECONDS = 24;
  const defaultPoints = Object.freeze([22, 40]);
  function lockBuilds(points = defaultPoints, baseHP = BASE) {
    if (!Array.isArray(points) || points.length !== 2) throw new Error('需要两名选手');
    return Object.freeze(points.map(hp => {
      if (!Number.isInteger(hp) || hp < 0 || hp > POINTS) throw new Error('加点超出范围');
      return Object.freeze({ hp, mp: POINTS - hp, maxHP: baseHP + hp, maxMP: BASE + POINTS - hp });
    }));
  }
  const copy = arr => arr.map(item => ({ ...item }));
  function observe(w, id) {
    return { tick: w.tick, time: w.tick / HZ, me: { ...w.players[id] }, foe: { ...w.players[1 - id] },
      orbs: copy(w.orbs), fields: copy(w.fields) };
  }
  // Generate one immutable-in-use replay from a fresh pair of local programs.
  // The same frames drive the scrubber, statistics and effect inspection.
  function simulate(builds, programs) {
    const w = create(builds), frames = [];
    const bots = programs.map(program => program());
    const save = () => frames.push({ tick: w.tick, players: copy(w.players), fields: copy(w.fields),
      orbs: copy(w.orbs), eventCount: w.events.length });
    save();
    while (w.tick < HZ * SECONDS && w.players.every(p => p.hp > 0)) {
      const intents = bots.map((bot, i) => bot(observe(w, i)));
      step(w, intents);
      save();
    }
    const [a, b] = w.players;
    const diff = a.hp * b.maxHP - b.hp * a.maxHP;
    return { frames, events: w.events, end: w.tick, final: w.players, winner: diff === 0 ? -1 : diff > 0 ? 0 : 1 };
  }
  function start(roster, points = defaultPoints) {
    const builds = lockBuilds(points);
    const rounds = [];
    function play(versions) {
      const programs = roster.map((bot, i) => bot.versions[versions[i]]?.program);
      if (programs.some(p => typeof p !== 'function')) throw new Error('未知的策略版本');
      return { ...simulate(builds, programs), versions: [...versions], builds };
    }
    function restart() {
      rounds.length = 0;
      rounds.push(play([0, 0]));
      return rounds[0];
    }
    function halftime(versions) {
      rounds[1] = play(versions);
      return rounds[1];
    }
    restart();
    return Object.freeze({ builds, rounds, restart, halftime });
  }
  return Object.freeze({ POINTS, BASE, SECONDS, defaultPoints, lockBuilds, simulate, start });
})();
