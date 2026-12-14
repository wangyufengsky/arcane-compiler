// 角色名：折跃星陨 (92 HP / 90 MP) · 晴空庭院 v0.1.3
// 原创技能：
// 1. 二段折轨星陨炎：主动压进至 8~13 格中近距，全造物 0Hz 零回调预算泄漏，由角色 60Hz 统一制导；
//    先以低耗一段推力（~22 格/秒）逼出对手闪避方向，一段结束瞬间贴近二次变向加速至 38 格/秒直切逃逸路径，
//    末段可零损中断未完成读条精准纠偏并在最近点拐点 1 帧瞬爆，同时严格规避岩石与空中球体误融合。
// 2. 寒霜庇护与偏转弹反：脚下遭遇任意高伤地火（含巨型融合火海的持续期）时，3 帧凝聚 2 能量寒霜就地熄灭并驻守冰洞庇护；
//    主动远离静止/慢速敌方与融合高能火球，并对走位难以避开的敌方来袭火球施以廉价侧推偏转。
// 3. 烈焰推锁与血蓝熔炉：近距引爆后伺机将试图逃离的对手推回火心吃满炽热伤害；
//    搭配免费 60Hz 扫掠走位、满蓝溢出分批回血与终局精准换血锁胜。
'use strict';

module.exports = {
  name: '折跃星陨',
  hp: 50,
  create(side) {
    const me = side === 0 ? 'blue' : 'amber';
    const enemy = side === 0 ? 'amber' : 'blue';

    const BOUNDS = { left: 6, right: 66, top: 5.5, bottom: 29.5 };
    const CENTER = { x: 36, y: 17.5 };
    const DT = 1 / 60;
    const BUDGET_LIMIT = 120;
    const MANA_PER_SEC = 40;
    const IMPULSE_PER_FRAME = 5;

    // 滚动 60 帧预算精确追踪（全造物 hz=0，此环表与裁判完全一致）
    const budgetRing = new Array(60).fill(0);
    let budgetUsed = 0;

    // 己方造物与战局追踪
    // id -> { kind, role, bornTick, stage(0:未发 1:一段加速 2:二段巡航), stageEndTick, guides, curved }
    const myOrbs = new Map();
    const knownOrbIds = new Set();
    const extinguishedPockets = []; // { x, y, r, tick, until }
    const myFlames = []; // { x, y, r, start, energy }
    const deflectedIds = new Set();
    let pendingCreateRole = null;
    let prevCasting = null;

    let lastMoveX = 0;
    let lastMoveY = 0;
    let lastMoveTick = -100;
    let lastDeflectTick = -100;
    let lastExtinguishTick = -100;
    let lastGuideTick = -100;
    let lastPinTick = -100;

    function dist(a, b) {
      return Math.hypot(a.x - b.x, a.y - b.y);
    }

    function clamp(v, lo, hi) {
      return v < lo ? lo : v > hi ? hi : v;
    }

    function castFrames(costTenths, impulse = 0) {
      const fCost = Math.max(1, Math.ceil(costTenths * 60 / (10 * MANA_PER_SEC)));
      const fImp = impulse > 0 ? Math.ceil(impulse / IMPULSE_PER_FRAME) : 1;
      return Math.max(fCost, fImp);
    }

    function pushCostTenths(caster, source, target, impulse) {
      const local = Math.ceil(impulse * (20 + dist(caster, target)) / 20);
      const loss = Math.ceil(local * dist(source, caster) / 20);
      return local + loss;
    }

    function segClosest(px, py, ax, ay, bx, by) {
      const dx = bx - ax;
      const dy = by - ay;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1e-12) return { d: Math.hypot(px - ax, py - ay), t: 0, cx: ax, cy: ay };
      let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const cx = ax + t * dx;
      const cy = ay + t * dy;
      return { d: Math.hypot(px - cx, py - cy), t, cx, cy };
    }

    function findBlockingRock(ax, ay, bx, by, orbR, rocks, extraMargin = 0.14) {
      let first = null;
      let bestT = Infinity;
      for (let i = 0; i < rocks.length; i++) {
        const r = rocks[i];
        const info = segClosest(r.x, r.y, ax, ay, bx, by);
        if (info.d < r.r + orbR + extraMargin && info.t > 0.01 && info.t < 0.99 && info.t < bestT) {
          bestT = info.t;
          first = { rock: r, ...info };
        }
      }
      return first;
    }

    // 检查沿指定方向发射是否会撞上场上其他球体（防止冰火相消或把火球喂进巨型融合球）
    function hitsOtherOrbAlongRay(origin, originId, ux, uy, vSpeed, orbR, allOrbs, maxDist) {
      for (let i = 0; i < allOrbs.length; i++) {
        const eo = allOrbs[i];
        if (eo.id === originId) continue;
        const rvx = ux * vSpeed - eo.vx;
        const rvy = uy * vSpeed - eo.vy;
        const rvSq = rvx * rvx + rvy * rvy;
        if (rvSq < 1e-4) {
          if (segClosest(eo.x, eo.y, origin.x, origin.y, origin.x + ux * maxDist, origin.y + uy * maxDist).d < orbR + eo.radius + 0.35) {
            return true;
          }
          continue;
        }
        const rx = origin.x - eo.x;
        const ry = origin.y - eo.y;
        const t = clamp(-(rx * rvx + ry * rvy) / rvSq, 0, maxDist / Math.max(10, vSpeed));
        const dMin = Math.hypot(rx + rvx * t, ry + rvy * t);
        if (dMin < orbR + eo.radius + 0.38) return true;
      }
      return false;
    }

    // 预测火球发射提前量（计入推力加速阶段，自动绕石并避免撞击场上其他球）
    function predictIntercept(origin, originId, vFinal, nTicks, foe, rocks, allOrbs, orbR) {
      const tAcc = nTicks * DT;
      let tx = foe.x;
      let ty = foe.y;
      for (let iter = 0; iter < 4; iter++) {
        const d = Math.hypot(tx - origin.x, ty - origin.y);
        const tFlight = d / Math.max(12, vFinal) + 0.45 * tAcc;
        const leadFactor = clamp(1.0 - tFlight * 0.22, 0.62, 0.96);
        const predT = Math.min(tFlight, 1.05) * leadFactor;
        tx = clamp(foe.x + foe.vx * predT, BOUNDS.left + 1.2, BOUNDS.right - 1.2);
        ty = clamp(foe.y + foe.vy * predT, BOUNDS.top + 1.2, BOUNDS.bottom - 1.2);
      }

      const dTotal = Math.hypot(tx - origin.x, ty - origin.y) || 1;
      const baseAng = Math.atan2(ty - origin.y, tx - origin.x);
      const directUx = Math.cos(baseAng);
      const directUy = Math.sin(baseAng);

      const directBlocked = !!findBlockingRock(origin.x, origin.y, tx, ty, orbR, rocks, 0.16);
      const directOrbClash = hitsOtherOrbAlongRay(origin, originId, directUx, directUy, vFinal * 0.85, orbR, allOrbs, dTotal);

      if (!directBlocked && !directOrbClash) {
        return { dir: [directUx, directUy], tx, ty, curved: false, clear: true };
      }

      for (let step = 1; step <= 14; step++) {
        const off = step * 0.08;
        for (const sign of [1, -1]) {
          const ang = baseAng + sign * off;
          const ux = Math.cos(ang);
          const uy = Math.sin(ang);
          const ex = origin.x + ux * dTotal;
          const ey = origin.y + uy * dTotal;
          if (!findBlockingRock(origin.x, origin.y, ex, ey, orbR, rocks, 0.18) &&
              !hitsOtherOrbAlongRay(origin, originId, ux, uy, vFinal * 0.85, orbR, allOrbs, dTotal)) {
            return { dir: [ux, uy], tx, ty, curved: true, clear: true };
          }
        }
      }

      for (let step = 1; step <= 14; step++) {
        const off = step * 0.08;
        for (const sign of [1, -1]) {
          const ang = baseAng + sign * off;
          const ux = Math.cos(ang);
          const uy = Math.sin(ang);
          const ex = origin.x + ux * dTotal;
          const ey = origin.y + uy * dTotal;
          if (!findBlockingRock(origin.x, origin.y, ex, ey, orbR, rocks, 0.14)) {
            return { dir: [ux, uy], tx, ty, curved: true, clear: true };
          }
        }
      }

      return { dir: [directUx, directUy], tx, ty, curved: false, clear: false };
    }

    // 判断位置是否处于未熄灭地火中，以及是否正身处“冰洞庇护区”（覆盖炽热期与巨型高伤火海持续期）
    function inspectFlameStatus(x, y, flames, tick) {
      let totalRate = 0;
      let maxRemHot = 0;
      let worstFlame = null;
      let insideSafeOasis = false;
      let oasisCenter = null;

      for (let i = 0; i < flames.length; i++) {
        const f = flames[i];
        const d = Math.hypot(x - f.x, y - f.y);
        if (d > f.r + 0.12) continue;

        const remHot = Math.max(0, 15 - (tick - f.start));
        const remTicks = Math.max(0, f.end - tick);
        const rate = remHot > 0 ? (f.energy / 30) : (f.energy / 210);

        let clearedPocket = null;
        for (let j = 0; j < extinguishedPockets.length; j++) {
          const p = extinguishedPockets[j];
          if (p.tick >= f.start && Math.hypot(x - p.x, y - p.y) <= p.r - 0.14) {
            clearedPocket = p;
            break;
          }
        }
        if (clearedPocket) {
          // 无论炽热期还是巨型火海持续期，只要外圈每帧伤害仍高且宽，就留在冰洞庇护内！
          if ((remHot > 0 || (rate >= 0.35 && remTicks > 8)) && f.r - d > 0.45) {
            insideSafeOasis = true;
            oasisCenter = clearedPocket;
          }
          continue;
        }

        totalRate += rate;
        if (remHot > maxRemHot) maxRemHot = remHot;
        if (!worstFlame || rate > worstFlame.rate) {
          worstFlame = { flame: f, dist: d, remHot, remTicks, rate, distToEdge: Math.max(0, f.r - d) };
        }
      }
      return { totalRate, maxRemHot, worstFlame, insideSafeOasis, oasisCenter };
    }

    function analyzeIncomingOrb(orb, self, effEnergy = orb.energy) {
      const sp = Math.hypot(orb.vx, orb.vy);
      if (sp < 2) return null;
      const rx = self.x - orb.x;
      const ry = self.y - orb.y;
      const rvx = self.vx - orb.vx;
      const rvy = self.vy - orb.vy;
      const tcaOrb = (rx * orb.vx + ry * orb.vy) / (sp * sp);
      if (tcaOrb < -0.05 || tcaOrb > 1.8) return null;
      const cx = orb.x + orb.vx * Math.max(0, tcaOrb);
      const cy = orb.y + orb.vy * Math.max(0, tcaOrb);
      const miss = Math.hypot(self.x - cx, self.y - cy);
      const relSq = rvx * rvx + rvy * rvy;
      const tcaRel = relSq > 1e-4 ? clamp(-(rx * rvx + ry * rvy) / relSq, 0, 1.8) : 0;
      const relMiss = Math.hypot(rx + rvx * tcaRel, ry + rvy * tcaRel);
      const blastR = Math.sqrt(effEnergy / 5);
      return { sp, tcaOrb, miss, tcaRel, relMiss, blastR };
    }

    // 60Hz 免费智能走位：弹道躲避 + 远离巨型敌方/融合火球 + 冰洞庇护 + 离火 + 绕石开线 + 8~13 格高压控距
    function computeMoveDir(self, foe, rocks, allOrbs, myShares, flames, flameStatus, tick) {
      let gx = 0;
      let gy = 0;
      let immediateOrbThreat = false;

      // 1. 规避所有含敌方份额的火球/冰球（包括静止或慢速的巨型融合火球！）
      for (let i = 0; i < allOrbs.length; i++) {
        const o = allOrbs[i];
        const isPureMine = myOrbs.has(o.id) && myShares[o.id] === undefined;
        if (isPureMine) continue;
        const enemyShare = myShares[o.id] !== undefined ? Math.max(0, o.energy - myShares[o.id]) : o.energy;
        if (enemyShare <= 1) continue;

        const blastR = Math.sqrt(enemyShare / 5);
        const sp = Math.hypot(o.vx, o.vy);
        if (sp < 2) {
          // 静止或慢速的敌方/融合火球：严禁走进其爆炸半径内！
          if (o.kind === 'fire') {
            const dx = self.x - o.x;
            const dy = self.y - o.y;
            const d = Math.hypot(dx, dy);
            const safeR = blastR + 1.8;
            if (d < safeR && d > 1e-3) {
              if (d < blastR + 0.5) immediateOrbThreat = true;
              const w = (safeR - d) * 14;
              gx += (dx / d) * w;
              gy += (dy / d) * w;
            }
          }
          continue;
        }

        const info = analyzeIncomingOrb(o, self, enemyShare);
        if (!info) continue;
        const dangerR = o.kind === 'fire' ? info.blastR + 1.45 : info.blastR + 0.9;
        if (info.tcaOrb < 1.3 && info.miss < dangerR) {
          if (info.tcaOrb < 0.65 && o.kind === 'fire') immediateOrbThreat = true;
          const ux = o.vx / info.sp;
          const uy = o.vy / info.sp;
          const p1x = -uy, p1y = ux;
          const p2x = uy, p2y = -ux;
          const scoreSide = (px, py) => {
            const nx = self.x + px * 3.5;
            const ny = self.y + py * 3.5;
            let s = 0;
            const wm = Math.min(nx - BOUNDS.left, BOUNDS.right - nx, ny - BOUNDS.top, BOUNDS.bottom - ny);
            s += Math.min(wm, 4.5) * 3;
            for (let k = 0; k < rocks.length; k++) {
              const r = rocks[k];
              if (Math.hypot(nx - r.x, ny - r.y) < r.r + self.r + 1.2) s -= 15;
            }
            for (let k = 0; k < flames.length; k++) {
              const f = flames[k];
              if (Math.hypot(nx - f.x, ny - f.y) < f.r + 0.4) s -= 20;
            }
            const sameSide = (px * (self.x - o.x) + py * (self.y - o.y)) >= 0;
            if (sameSide && info.miss > 0.35) s += 14;
            return s;
          };
          const useP1 = scoreSide(p1x, p1y) >= scoreSide(p2x, p2y);
          const urgency = clamp(1.3 - info.tcaOrb, 0.25, 1.3) * (o.kind === 'fire' ? 26 : 12);
          gx += (useP1 ? p1x : p2x) * urgency;
          gy += (useP1 ? p1y : p2y) * urgency;
        }
      }

      // 驻守已熄灭的寒霜安全洞中心，直到周围火圈危险解除或遭遇新火球
      if (flameStatus.insideSafeOasis && !immediateOrbThreat && flameStatus.oasisCenter) {
        const dxO = flameStatus.oasisCenter.x - self.x;
        const dyO = flameStatus.oasisCenter.y - self.y;
        const dO = Math.hypot(dxO, dyO);
        return dO > 0.12 ? { x: dxO / dO, y: dyO / dO } : { x: 0, y: 0 };
      }

      // 2. 脱离未熄灭的地火
      for (let i = 0; i < flames.length; i++) {
        const f = flames[i];
        const dx = self.x - f.x;
        const dy = self.y - f.y;
        const d = Math.hypot(dx, dy);
        if (d < f.r + 0.85) {
          let cleared = false;
          for (let j = 0; j < extinguishedPockets.length; j++) {
            const p = extinguishedPockets[j];
            if (p.tick >= f.start && Math.hypot(self.x - p.x, self.y - p.y) <= p.r - 0.16) {
              cleared = true;
              break;
            }
          }
          if (!cleared) {
            const hot = (tick - f.start < 16) ? 30 : (f.energy > 50 ? 22 : 12);
            const w = hot * (f.r + 1.0 - d);
            if (d > 1e-3) {
              gx += (dx / d) * w;
              gy += (dy / d) * w;
            } else {
              gx += (CENTER.x - self.x) * 2;
              gy += (CENTER.y - self.y) * 2;
            }
          }
        }
      }

      // 3. 躲避高速移动的岩石
      for (let i = 0; i < rocks.length; i++) {
        const r = rocks[i];
        const sp = Math.hypot(r.vx, r.vy);
        if (sp > 4) {
          const ux = r.vx / sp, uy = r.vy / sp;
          const rx = self.x - r.x, ry = self.y - r.y;
          const along = rx * ux + ry * uy;
          const cross = rx * uy - ry * ux;
          if (along > -0.5 && along < sp * 0.8 + r.r + self.r && Math.abs(cross) < r.r + self.r + 1.2) {
            const sign = cross >= 0 ? 1 : -1;
            gx += uy * sign * 22;
            gy += -ux * sign * 22;
          }
        }
      }

      // 4. 战术控距与主动寻线（中近距 8.2~12.8 格高压压制，后期血量大幅领先时 18~24 格稳健拉扯）
      const dx = foe.x - self.x;
      const dy = foe.y - self.y;
      const dFoe = Math.hypot(dx, dy) || 1;
      const ux = dx / dFoe;
      const uy = dy / dFoe;

      const hpLead = (self.hp / self.maxHP) - (foe.hp / foe.maxHP);
      const lateProtect = tick > 1100 && hpLead > 0.12;
      const idealMin = lateProtect ? 18 : 8.2;
      const idealMax = lateProtect ? 25 : 12.8;

      const phase = Math.floor(tick / 34);
      const strafeDir = ((phase % 2 === 0) ? 1 : -1) * (side === 0 ? 1 : -1);
      gx += -uy * strafeDir * 4.5;
      gy += ux * strafeDir * 4.5;

      if (dFoe > idealMax) {
        const pull = Math.min(9.5, (dFoe - idealMax) * 0.85 + 3.5);
        gx += ux * pull;
        gy += uy * pull;
      } else if (dFoe < idealMin) {
        const push = Math.min(8.5, (idealMin - dFoe) * 1.15 + 2.5);
        gx -= ux * push;
        gy -= uy * push;
      }

      // 主动绕出遮挡射界的岩石，寻找干净直飞弹道
      const losBlk = findBlockingRock(self.x, self.y, foe.x, foe.y, 1.0, rocks, 0.22);
      if (losBlk) {
        const r = losBlk.rock;
        const sideCross = (r.x - self.x) * uy - (r.y - self.y) * ux;
        const dodgeSign = sideCross >= 0 ? -1 : 1;
        gx += -uy * dodgeSign * 8.0;
        gy += ux * dodgeSign * 8.0;
      }

      // 5. 墙体排斥与静态岩石切线防撞
      if (self.x < BOUNDS.left + 3.8) gx += (BOUNDS.left + 3.8 - self.x) * 3.5;
      if (self.x > BOUNDS.right - 3.8) gx -= (self.x - (BOUNDS.right - 3.8)) * 3.5;
      if (self.y < BOUNDS.top + 3.2) gy += (BOUNDS.top + 3.2 - self.y) * 3.5;
      if (self.y > BOUNDS.bottom - 3.2) gy -= (self.y - (BOUNDS.bottom - 3.2)) * 3.5;

      for (let i = 0; i < rocks.length; i++) {
        const r = rocks[i];
        const rx = self.x - r.x;
        const ry = self.y - r.y;
        const rd = Math.hypot(rx, ry);
        const safeR = self.r + r.r + 1.3;
        if (rd < safeR && rd > 1e-4) {
          const rep = (safeR - rd) * 10;
          gx += (rx / rd) * rep;
          gy += (ry / rd) * rep;
        }
      }

      const len = Math.hypot(gx, gy);
      return len > 1e-4 ? { x: gx / len, y: gy / len } : { x: 0, y: 0 };
    }

    return {
      hz: 60,
      decide({ tick, self, world, myShares, casting }) {
        const slot = tick % 60;
        budgetUsed -= budgetRing[slot];
        budgetRing[slot] = 0;

        let usedNow = 1;
        const avail = () => BUDGET_LIMIT - budgetUsed - usedNow - 4;
        const hardAvail = () => BUDGET_LIMIT - budgetUsed - usedNow - 1;

        const foe = world[enemy];
        if (!self || !foe) {
          budgetRing[slot] = usedNow;
          budgetUsed += usedNow;
          return null;
        }

        while (extinguishedPockets.length && extinguishedPockets[0].until <= tick) {
          extinguishedPockets.shift();
        }
        while (myFlames.length && tick - myFlames[0].start > 24) {
          myFlames.shift();
        }

        const createJustFinished = prevCasting && prevCasting.type === 'create' &&
                                   (!casting || casting.type !== 'create' || casting.elapsed === 0);
        const finishedKind = createJustFinished ? prevCasting.kind : null;

        const rocks = [];
        const allOrbs = [];
        const flames = [];
        const currentOrbIdSet = new Set();
        const newlyAppearedOrbs = [];

        for (const [id, obj] of Object.entries(world)) {
          if (obj.kind === 'rock') {
            rocks.push({ id, ...obj });
          } else if (obj.kind === 'fire' || obj.kind === 'ice') {
            currentOrbIdSet.add(id);
            const item = { id, ...obj };
            allOrbs.push(item);
            if (!knownOrbIds.has(id)) {
              knownOrbIds.add(id);
              newlyAppearedOrbs.push(item);
            }
          } else if (obj.kind === 'flame') {
            flames.push({ id, ...obj });
          }
        }

        let matchedNewCreate = false;
        for (let i = 0; i < newlyAppearedOrbs.length; i++) {
          const o = newlyAppearedOrbs[i];
          if (myShares[o.id] !== undefined) {
            if (myShares[o.id] > 0) {
              const sp = Math.hypot(o.vx, o.vy);
              myOrbs.set(o.id, {
                kind: o.kind,
                role: 'attack',
                bornTick: tick,
                stage: sp >= 12 ? 2 : 0,
                stageEndTick: tick,
                guides: 0,
                curved: false,
                fused: true
              });
            }
          } else if (!matchedNewCreate && finishedKind && o.kind === finishedKind &&
                     Math.hypot(o.x - self.x, o.y - self.y) < 1.0 &&
                     Math.hypot(o.vx, o.vy) < 0.5) {
            myOrbs.set(o.id, {
              kind: o.kind,
              role: pendingCreateRole || (o.kind === 'ice' ? 'extinguish' : 'attack'),
              bornTick: tick,
              stage: 0,
              stageEndTick: tick,
              guides: 0,
              curved: false,
              fused: false
            });
            pendingCreateRole = null;
            matchedNewCreate = true;
          }
        }

        for (const id of [...myOrbs.keys()]) {
          if (!currentOrbIdSet.has(id) || (myShares[id] !== undefined && myShares[id] <= 0)) {
            myOrbs.delete(id);
          }
        }

        const myActiveOrbs = [];
        const enemyOrbs = [];
        for (let i = 0; i < allOrbs.length; i++) {
          const o = allOrbs[i];
          if (myOrbs.has(o.id)) {
            myActiveOrbs.push({ ...o, meta: myOrbs.get(o.id) });
          } else {
            enemyOrbs.push(o);
          }
        }

        const actions = [];
        let simCasting = casting;
        let simMP = self.mp;

        const addAct = (req, urgent = false) => {
          const rem = urgent ? hardAvail() : avail();
          if (rem <= 0) return false;
          actions.push(req);
          usedNow++;
          return true;
        };

        const canCancelCurrent = (priority) => {
          if (!simCasting) return true;
          if (simCasting.type === 'release') return false;
          if (simCasting.type === 'create' || simCasting.type === 'exchange') {
            if (priority >= 3) return true;
            const left = simCasting.total > 0 ? simCasting.total - simCasting.elapsed : 99;
            return priority >= 2 && left > 4;
          }
          if (simCasting.type === 'push') {
            return priority >= 3;
          }
          return false;
        };

        const cancelAndClear = () => {
          if (!simCasting) return true;
          if (!addAct({ type: 'cancel' }, true)) return false;
          simCasting = null;
          pendingCreateRole = null;
          return true;
        };

        // ============================================================
        // 优先级 1：就地释放我方灭火冰球（1 帧瞬灭脚下烈焰，建立冰洞庇护）
        // ============================================================
        const extOrb = myActiveOrbs.find(o => o.meta.role === 'extinguish' && o.kind === 'ice');
        if (extOrb) {
          const amt = myShares[extOrb.id] ?? extOrb.energy;
          if (amt > 0 && canCancelCurrent(3)) {
            if (!simCasting || cancelAndClear()) {
              if (addAct({ type: 'release', target: extOrb.id, amount: amt }, true)) {
                extinguishedPockets.push({
                  x: extOrb.x,
                  y: extOrb.y,
                  r: Math.sqrt(amt / 5),
                  tick,
                  until: tick + 120
                });
                simCasting = { type: 'release' };
              }
            }
          }
        }

        // ============================================================
        // 优先级 2：帧级精准引爆我方火球（60Hz 最近点拐点 1 帧瞬爆！）
        // ============================================================
        if (!simCasting || canCancelCurrent(3)) {
          let bestDet = null;
          let bestDetScore = -1e9;
          for (let i = 0; i < myActiveOrbs.length; i++) {
            const o = myActiveOrbs[i];
            if (o.kind !== 'fire') continue;
            const amt = myShares[o.id] ?? o.energy;
            if (amt <= 0) continue;

            const dSelf = dist(o, self);
            const rFlame = Math.sqrt(amt / 5);
            if (o.meta.stage === 0 && dSelf < rFlame + 0.3) continue;

            const dNow = dist(o, foe);
            const nextOx = o.x + o.vx * DT;
            const nextOy = o.y + o.vy * DT;
            const nextFx = foe.x + foe.vx * DT;
            const nextFy = foe.y + foe.vy * DT;
            const dNext = Math.hypot(nextOx - nextFx, nextOy - nextFy);

            const willExit = nextOx < BOUNDS.left + 0.1 || nextOx > BOUNDS.right - 0.1 ||
                             nextOy < BOUNDS.top + 0.1 || nextOy > BOUNDS.bottom - 0.1;
            const willHitRock = rocks.some(r => Math.hypot(nextOx - r.x, nextOy - r.y) < r.r + o.radius + 0.08);
            const willHitIce = enemyOrbs.some(eo => eo.kind === 'ice' &&
              Math.hypot(nextOx - (eo.x + eo.vx * DT), nextOy - (eo.y + eo.vy * DT)) < eo.radius + o.radius + 0.14);

            if (dSelf < rFlame + 0.05 && foe.hp > amt * 0.45) continue;

            let shouldDet = false;
            let score = 0;
            if (dNow <= 0.65) {
              shouldDet = true;
              score = 200 + amt;
            } else if (dNow < rFlame - 0.10 && dNext >= dNow - 0.02) {
              shouldDet = true;
              score = 150 + amt - dNow * 15;
            } else if ((willExit || willHitRock || willHitIce) && dNow < rFlame + 0.05) {
              shouldDet = true;
              score = 100 + amt - dNow * 10;
            }

            if (shouldDet && score > bestDetScore) {
              bestDetScore = score;
              bestDet = { orb: o, amt };
            }
          }

          if (bestDet) {
            if (!simCasting || cancelAndClear()) {
              if (addAct({ type: 'release', target: bestDet.orb.id, amount: bestDet.amt }, true)) {
                myFlames.push({
                  x: bestDet.orb.x,
                  y: bestDet.orb.y,
                  r: Math.sqrt(bestDet.amt / 5),
                  start: tick,
                  energy: bestDet.amt
                });
                simCasting = { type: 'release' };
              }
            }
          }
        }

        // ============================================================
        // 优先级 3：寒霜瞬灭（脚下遭遇任何未熄灭的高伤地火——含炽热期与巨型火海持续期！）
        // ============================================================
        const flameStatus = inspectFlameStatus(self.x, self.y, flames, tick);
        const needExtinguish = flameStatus.worstFlame &&
          flameStatus.totalRate >= 0.32 &&
          ((flameStatus.worstFlame.remHot >= 4 && flameStatus.worstFlame.distToEdge >= 0.30) ||
           (flameStatus.worstFlame.remTicks >= 15 && flameStatus.worstFlame.distToEdge >= 0.75));
        if (needExtinguish &&
            tick - lastExtinguishTick >= 8 &&
            !extOrb &&
            simMP >= 2.0 &&
            canCancelCurrent(3)) {
          if (!simCasting || cancelAndClear()) {
            const extEnergy = 2;
            if (addAct({ type: 'create', source: me, kind: 'ice', energy: extEnergy, size: 1, hz: 0, label: '寒霜瞬灭' }, true)) {
              pendingCreateRole = 'extinguish';
              lastExtinguishTick = tick;
              simCasting = { type: 'create', kind: 'ice', elapsed: 0 };
              simMP -= extEnergy;
            }
          }
        }

        // ============================================================
        // 优先级 4：偏转弹反（对走位难以避开的敌方高能火球施以低耗侧推偏转）
        // ============================================================
        if ((!simCasting || canCancelCurrent(2)) && tick - lastDeflectTick >= 22 && simMP >= 12) {
          let worstThreat = null;
          let worstUrg = -1;
          for (let i = 0; i < enemyOrbs.length; i++) {
            const o = enemyOrbs[i];
            if (o.kind !== 'fire' || o.energy < 14 || deflectedIds.has(o.id)) continue;
            const info = analyzeIncomingOrb(o, self);
            if (!info) continue;
            if (info.tcaOrb >= 0.15 && info.tcaOrb <= 0.55 && info.miss < info.blastR + 0.35 && info.relMiss < info.blastR + 0.15) {
              if (dist(self, o) > 22) continue;
              const urg = o.energy / Math.max(0.15, info.tcaOrb);
              if (urg > worstUrg) {
                worstUrg = urg;
                worstThreat = { orb: o, info };
              }
            }
          }

          if (worstThreat) {
            const o = worstThreat.orb;
            const info = worstThreat.info;
            const ux = o.vx / info.sp;
            const uy = o.vy / info.sp;
            const cross = (self.x - o.x) * uy - (self.y - o.y) * ux;
            const dirX = cross >= 0 ? -uy : uy;
            const dirY = cross >= 0 ? ux : -ux;
            const needDv = Math.min(10, (info.blastR + 1.1 - info.miss) / Math.max(0.15, info.tcaOrb) + 2.2);
            const imp = clamp(Math.ceil(needDv * o.mass), 12, 32);
            const cTenths = pushCostTenths(self, self, o, imp);
            const costMp = cTenths / 10;
            if (costMp <= simMP && costMp <= o.energy * 0.42 && castFrames(cTenths, imp) < info.tcaOrb * 60) {
              if (!simCasting || cancelAndClear()) {
                if (addAct({ type: 'push', source: me, target: o.id, direction: [dirX, dirY], impulse: imp }, true)) {
                  deflectedIds.add(o.id);
                  lastDeflectTick = tick;
                  simCasting = { type: 'push' };
                  simMP -= costMp;
                }
              }
            }
          }
        }

        // ============================================================
        // 优先级 5：二段折轨发射！（一段诱骗闪避 -> 二段贴近急拐至 38 u/s 直切逃逸路径）
        // ============================================================
        if (!simCasting) {
          // 5A. 先处理需要二段折轨加速的球（一段刚刚完成，对手已向一侧闪避，立刻二段拐向新位置！）
          const stage1Done = myActiveOrbs.find(o =>
            o.meta.role === 'attack' &&
            o.kind === 'fire' &&
            o.meta.stage === 1 &&
            tick >= o.meta.stageEndTick &&
            o.mass <= 6 &&
            dist(self, o) < 16 &&
            dist(o, foe) > 2.2
          );
          if (stage1Done) {
            const targetSpeed = 38;
            const approxImp = clamp(Math.ceil(18 * stage1Done.mass), 25, 85);
            const estTicks = castFrames(pushCostTenths(self, self, stage1Done, approxImp), approxImp);
            const aim = predictIntercept(stage1Done, stage1Done.id, targetSpeed, estTicks, foe, rocks, allOrbs, stage1Done.radius);
            const dvx = aim.dir[0] * targetSpeed - stage1Done.vx;
            const dvy = aim.dir[1] * targetSpeed - stage1Done.vy;
            let imp = clamp(Math.ceil(Math.hypot(dvx, dvy) * stage1Done.mass), 18, 95);
            let cTenths = pushCostTenths(self, self, stage1Done, imp);
            if (cTenths / 10 > simMP) {
              const mult = (20 + dist(self, stage1Done)) / 20;
              imp = Math.max(12, Math.floor((simMP * 10 - 1) / mult));
              cTenths = pushCostTenths(self, self, stage1Done, imp);
            }
            if (cTenths / 10 <= simMP && imp >= 12 && Math.hypot(dvx, dvy) > 1e-4) {
              if (addAct({
                type: 'push',
                source: me,
                target: stage1Done.id,
                direction: [dvx, dvy],
                impulse: imp
              }, true)) {
                stage1Done.meta.stage = 2;
                stage1Done.meta.curved = aim.curved;
                stage1Done.meta.stageEndTick = tick + castFrames(cTenths, imp);
                simCasting = { type: 'push' };
                simMP -= cTenths / 10;
              }
            } else {
              stage1Done.meta.stage = 2;
            }
          }
        }

        // 5B. 处理全新诞生的未发射攻击球（近距 9 格以内直接一段极速直杀，中远距采用二段折轨！）
        if (!simCasting) {
          const freshOrb = myActiveOrbs.find(o =>
            o.meta.role === 'attack' &&
            o.kind === 'fire' &&
            o.meta.stage === 0 &&
            o.mass <= 6 // 不浪费蓝量强推巨型融合球
          );
          if (freshOrb) {
            const dFoe = dist(freshOrb, foe);
            const useTwoStage = dFoe >= 10.5 && !freshOrb.meta.fused;
            const stage1Speed = useTwoStage ? 21 : 35;
            let imp = clamp(Math.ceil(stage1Speed * freshOrb.mass), 25, 130);
            let cTenths = pushCostTenths(self, self, freshOrb, imp);
            if (cTenths / 10 > simMP) {
              const mult = (20 + dist(self, freshOrb)) / 20;
              imp = Math.max(15, Math.floor((simMP * 10 - 1) / mult));
              cTenths = pushCostTenths(self, self, freshOrb, imp);
            }
            if (cTenths / 10 <= simMP && imp >= 15) {
              const estTicks = castFrames(cTenths, imp);
              const aim = predictIntercept(freshOrb, freshOrb.id, imp / freshOrb.mass, estTicks, foe, rocks, allOrbs, freshOrb.radius);
              if (addAct({
                type: 'push',
                source: me,
                target: freshOrb.id,
                direction: aim.dir,
                impulse: imp
              }, true)) {
                freshOrb.meta.stage = useTwoStage ? 1 : 2;
                freshOrb.meta.curved = aim.curved;
                freshOrb.meta.stageEndTick = tick + estTicks;
                simCasting = { type: 'push' };
                simMP -= cTenths / 10;
              }
            }
          }
        }

        // ============================================================
        // 优先级 6：末段主动制导（可零损中断未完成的 create，将偏航火球强行拉回敌方中心！）
        // ============================================================
        if ((!simCasting || canCancelCurrent(2)) && tick - lastGuideTick >= 6 && simMP >= 6 && avail() >= 2) {
          for (let i = 0; i < myActiveOrbs.length; i++) {
            const o = myActiveOrbs[i];
            if (o.kind !== 'fire' || o.meta.stage !== 2 || o.meta.guides >= 2 || o.mass > 6) continue;
            if (tick < o.meta.stageEndTick + 1) continue;
            const sp = Math.hypot(o.vx, o.vy);
            if (sp < 12) continue;
            const dMe = dist(self, o);
            if (dMe > 26) continue;

            const rx = foe.x - o.x;
            const ry = foe.y - o.y;
            const dFoe = Math.hypot(rx, ry);
            if (dFoe < 1.8 || dFoe > 22) continue;

            const ux = o.vx / sp;
            const uy = o.vy / sp;
            const tca = (rx * ux + ry * uy) / sp;
            if (tca < 0.06 || tca > 0.56) continue;

            if (o.meta.curved && findBlockingRock(o.x, o.y, foe.x, foe.y, o.radius, rocks, 0.12)) {
              continue;
            }

            const predX = clamp(foe.x + foe.vx * tca * 0.80, BOUNDS.left + 1.2, BOUNDS.right - 1.2);
            const predY = clamp(foe.y + foe.vy * tca * 0.80, BOUNDS.top + 1.2, BOUNDS.bottom - 1.2);
            const futureX = o.x + o.vx * tca;
            const futureY = o.y + o.vy * tca;
            const errX = predX - futureX;
            const errY = predY - futureY;
            const errDist = Math.hypot(errX, errY);

            const rFlame = Math.sqrt((myShares[o.id] ?? o.energy) / 5);
            if (errDist < Math.min(0.70, rFlame * 0.42)) continue;
            if (findBlockingRock(o.x, o.y, predX, predY, o.radius, rocks, 0.08)) continue;

            const effT = Math.max(0.10, tca - 0.03);
            const reqDv = errDist / effT;
            const imp = clamp(Math.ceil(reqDv * o.mass), 8, 36);
            const cTenths = pushCostTenths(self, self, o, imp);
            const costMp = cTenths / 10;
            const nFrames = castFrames(cTenths, imp);
            if (costMp <= simMP && costMp <= 7.5 && nFrames < tca * 60 + 2) {
              if (!simCasting || cancelAndClear()) {
                if (addAct({ type: 'push', source: me, target: o.id, direction: [errX, errY], impulse: imp }, true)) {
                  o.meta.guides++;
                  o.meta.curved = false;
                  lastGuideTick = tick;
                  simCasting = { type: 'push' };
                  simMP -= costMp;
                  break;
                }
              }
            }
          }
        }

        // ============================================================
        // 优先级 7：烈焰推锁（近距引爆后将试图逃离的对手推回火心！）
        // ============================================================
        if (!simCasting && tick - lastPinTick >= 35 && simMP >= 34 && avail() >= 2) {
          if (dist(self, foe) <= 14) {
            const activeMyFlame = myFlames.find(f =>
              tick - f.start <= 7 &&
              f.energy >= 14 &&
              dist(foe, f) < f.r - 0.15
            );
            if (activeMyFlame) {
              const outX = foe.x - activeMyFlame.x;
              const outY = foe.y - activeMyFlame.y;
              if (foe.vx * outX + foe.vy * outY > 1.0) {
                const imp = 28;
                const cTenths = pushCostTenths(self, self, foe, imp);
                if (cTenths / 10 <= simMP) {
                  if (addAct({ type: 'push', source: me, target: enemy, direction: [-outX, -outY], impulse: imp })) {
                    lastPinTick = tick;
                    simCasting = { type: 'push' };
                    simMP -= cTenths / 10;
                  }
                }
              }
            }
          }
        }

        // ============================================================
        // 优先级 8：空窗期回血 / 终局换血 / 造球主攻循环
        // ============================================================
        if (!simCasting && avail() >= 2) {
          const hpMissing = self.maxHP - self.hp;
          const ticksLeft = 1440 - tick;
          const endGameHeal = ticksLeft <= 120 && hpMissing >= 1 && simMP >= 2;
          const overflowHeal = simMP >= self.maxMP - 4.0 && hpMissing >= 2;
          const safeHeal = hpMissing >= 12 && simMP >= 52 && enemyOrbs.every(o => {
            const inf = analyzeIncomingOrb(o, self);
            return !inf || inf.miss > inf.blastR + 1.0;
          });

          if (endGameHeal || overflowHeal || safeHeal) {
            const maxPairsByHp = Math.floor(hpMissing);
            const maxPairsByTime = Math.max(0, Math.floor((ticksLeft - 8) / 3));
            const maxPairsByMp = Math.floor((endGameHeal ? simMP : Math.max(0, simMP - 28)) / 2);
            const capPairs = endGameHeal ? 20 : 6;
            const pairs = Math.min(maxPairsByHp, maxPairsByTime, maxPairsByMp, capPairs);
            if (pairs >= 1) {
              const amount = pairs * 2;
              if (addAct({ type: 'exchange', from: 'mp', amount })) {
                simCasting = { type: 'exchange' };
                simMP -= amount;
              }
            }
          }
        }

        // 主攻造球：保持高频火力，同时防与身边火球意外合并
        if (!simCasting && avail() >= 2) {
          const nearFireOrb = allOrbs.some(o => o.kind === 'fire' && dist(o, self) < o.radius + 2.2);
          const hasUnfinishedLaunch = myActiveOrbs.some(o => o.meta.role === 'attack' && o.meta.stage < 2 && o.mass <= 6);
          const soonNeedsGuide = myActiveOrbs.some(o => {
            if (o.kind !== 'fire' || o.meta.stage !== 2 || o.meta.guides >= 1 || o.mass > 6) return false;
            const sp = Math.hypot(o.vx, o.vy);
            if (sp < 14) return false;
            const tca = ((foe.x - o.x) * o.vx + (foe.y - o.y) * o.vy) / (sp * sp);
            return tca > 0.10 && tca < 0.42 && dist(self, o) < 22;
          });

          if (!nearFireOrb && !hasUnfinishedLaunch && !soonNeedsGuide) {
            const dFoe = dist(self, foe);
            let energy = 15;
            if (foe.hp <= 8) energy = 12;
            else if (simMP >= 62 && dFoe <= 16) energy = 19;
            else if (simMP < 32) energy = 13;

            const estLaunchImp = Math.ceil(36 * (energy / 5));
            const estLaunchCost = Math.ceil(estLaunchImp * 1.1) / 10;
            const createTicks = castFrames(energy * 10);
            const regenDuringCreate = Math.floor(createTicks / 6) * 2.6;

            if (simMP >= energy + 2.0 && (simMP - energy + regenDuringCreate) >= estLaunchCost + 2.0) {
              if (addAct({
                type: 'create',
                source: me,
                kind: 'fire',
                energy,
                size: 1,
                hz: 0,
                label: '折轨星陨炎'
              })) {
                pendingCreateRole = 'attack';
                simCasting = { type: 'create', kind: 'fire', elapsed: 0 };
                simMP -= energy;
              }
            }
          }
        }

        // ============================================================
        // 优先级 9：按需更新免费移动向量
        // ============================================================
        if (avail() >= 1) {
          const mv = computeMoveDir(self, foe, rocks, allOrbs, myShares, flames, flameStatus, tick);
          const dot = mv.x * lastMoveX + mv.y * lastMoveY;
          const urgentMove = flameStatus.totalRate > 0 || flameStatus.insideSafeOasis || enemyOrbs.some(o => {
            const inf = analyzeIncomingOrb(o, self);
            return inf && inf.tcaOrb < 0.7 && inf.miss < inf.blastR + 1.2;
          });
          const interval = urgentMove ? 2 : 5;
          const needMove = (tick === 0) ||
                           (dot < 0.92 && tick - lastMoveTick >= interval) ||
                           (tick - lastMoveTick >= 18);
          if (needMove) {
            if (addAct({ type: 'move', x: mv.x, y: mv.y }, urgentMove)) {
              lastMoveX = mv.x;
              lastMoveY = mv.y;
              lastMoveTick = tick;
            }
          }
        }

        prevCasting = casting;
        budgetRing[slot] = usedNow;
        budgetUsed += usedNow;
        return actions.length ? actions : null;
      }
    };
  }
};
