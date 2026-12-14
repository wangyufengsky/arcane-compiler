// 角色名：折跃星陨 (92 HP / 90 MP) · 熔心圆庭 v0.1.7
// 原创魔法体系：
// 1. 星陨极速炎：利用同帧别名组合（create+push）零前摇瞬发 48~64 格/秒高速火球，自动筛除深石阻挡并绕开空中球体；
//    飞行中由 60Hz 核心在末段施加瞬时变轨制导锁死闪避与弹反，并于最近点拐点瞬爆。
// 2. 破霜陨石（反灭火穿甲弹）：一旦侦测到对手高频使用寒霜灭火（2 MP 消火），近中距自动穿插发射高速 7 耐久实体陨石，
//    既无法被冰面熄灭又极难低费偏转，直击造成 7 点全额不可熄灭物理伤害。
// 3. 熔心逐浪推 & 熔冰炽矢：精准依据冰/陆制动距离仅在对手贴边（陆地 <=1.6 格、冰面 <=3.5 格或缩圈前夕）时
//    以直推或挂载 onHit 的零损逐浪弹轰入岩浆，并对岩浆上凝冰自救的对手速射熔冰炽矢融冰处决。
// 4. 瞬霜灭火 & 踏浆凝冰 & 瞬发偏转：次帧 2 MP 瞬灭脚下高伤地火并驻守冰洞庇护，落浆当帧凝冰垫脚并向心反推回台，
//    配合 onNotice 提前抢占内圈、高频变向走位与零帧偏转弹反，全程零失败、预算充裕。
'use strict';

module.exports = {
  name: '折跃星陨',
  hp: 50,
  create(side) {
    const me = side === 0 ? 'blue' : 'amber';
    const enemy = side === 0 ? 'amber' : 'blue';

    const DT = 1 / 60;
    const BUDGET_LIMIT = 120;

    // 滚动 60 帧预算追踪
    const budgetRing = new Array(60).fill(0);
    let budgetUsed = 0;

    // 战局状态与己方造物管理
    const myOrbs = new Map(); // id -> { kind, role, bornTick, guides, curved, fused }
    const knownOrbIds = new Set();
    const extinguishedPockets = []; // { x, y, r, tick, until }
    const myFlames = []; // { x, y, r, start, energy }
    const deflectedIds = new Set();
    const pendingOrbs = []; // { kind, role, x, y, vx, vy, bornTick, curved }

    let enemyExtinguishCount = 0;
    let lastFoeHp = null;
    let lastFoeDmgTick = 0;
    let lastMoveX = 0;
    let lastMoveY = 0;
    let lastMoveTick = -100;
    let lastShotTick = -100;
    let lastRockShotTick = -100;
    let lastGuideTick = -100;
    let lastDeflectTick = -100;
    let lastExtinguishTick = -100;
    let lastLavaSaveTick = -100;
    let lastShoveTick = -100;
    let urgentNoticeRadius = null;

    function dist(a, b) {
      return Math.hypot(a.x - b.x, a.y - b.y);
    }

    function clamp(v, lo, hi) {
      return v < lo ? lo : v > hi ? hi : v;
    }

    // 0.1.7 瞬发精确费用（双倍魔力定价）
    function createCost(energy, size = 1) {
      return 2 * energy * size * size;
    }

    function pushCost(caster, source, target, impulse) {
      const local = Math.ceil(impulse * (20 + dist(caster, target)) / 20);
      const loss = Math.ceil(local * dist(source, caster) / 20);
      return Math.ceil((local + loss) * 2) / 10;
    }

    function insideBounds(x, y, r, bounds, margin = 0.05) {
      const m = r + margin;
      return x >= bounds.left + m && x <= bounds.right - m &&
             y >= bounds.top + m && y <= bounds.bottom - m;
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

    // 所有岩石（含岩浆石桥）都会拦截飞行球体和飞行岩石
    function findBlockingRock(ax, ay, bx, by, projR, rocks, extraMargin = 0.14) {
      let first = null;
      let bestT = Infinity;
      for (let i = 0; i < rocks.length; i++) {
        const r = rocks[i];
        const info = segClosest(r.x, r.y, ax, ay, bx, by);
        if (info.d < r.r + projR + extraMargin && info.t > 0.01 && info.t < 0.99 && info.t < bestT) {
          bestT = info.t;
          first = { rock: r, ...info };
        }
      }
      return first;
    }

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
        if (dMin < orbR + eo.radius + 0.36) return true;
      }
      return false;
    }

    // 瞬发高速火球弹道解算（严控偏转角 <= 22°，深度遮挡宁可等 0.15s 绕柱开线也不白丢魔力！）
    function solveAim(origin, originId, speed, foe, rocks, allOrbs, orbR, map) {
      let tx = foe.x;
      let ty = foe.y;
      for (let iter = 0; iter < 4; iter++) {
        const d = Math.hypot(tx - origin.x, ty - origin.y);
        const tFlight = d / Math.max(12, speed);
        const leadFactor = clamp(1.0 - tFlight * 0.22, 0.62, 0.95);
        const predT = Math.min(tFlight, 0.90) * leadFactor;
        tx = clamp(foe.x + foe.vx * predT, map.bounds.left + 1.5, map.bounds.right - 1.5);
        ty = clamp(foe.y + foe.vy * predT, map.bounds.top + 1.5, map.bounds.bottom - 1.5);
      }

      const dTotal = Math.hypot(tx - origin.x, ty - origin.y) || 1;
      const baseAng = Math.atan2(ty - origin.y, tx - origin.x);
      const ux0 = Math.cos(baseAng);
      const uy0 = Math.sin(baseAng);

      const blk0 = !!findBlockingRock(origin.x, origin.y, tx, ty, orbR, rocks, 0.16);
      const orb0 = hitsOtherOrbAlongRay(origin, originId, ux0, uy0, speed, orbR, allOrbs, dTotal);
      if (!blk0 && !orb0) {
        return { dir: [ux0, uy0], tx, ty, curved: false, clear: true };
      }

      // 仅允许小角度（<= 22°）弧线绕石/绕球，防止偏角过大白白撞墙浪费魔力
      for (let step = 1; step <= 5; step++) {
        const off = step * 0.075;
        for (const sign of [1, -1]) {
          const ang = baseAng + sign * off;
          const ux = Math.cos(ang);
          const uy = Math.sin(ang);
          const ex = origin.x + ux * dTotal;
          const ey = origin.y + uy * dTotal;
          if (!findBlockingRock(origin.x, origin.y, ex, ey, orbR, rocks, 0.18) &&
              !hitsOtherOrbAlongRay(origin, originId, ux, uy, speed, orbR, allOrbs, dTotal)) {
            return { dir: [ux, uy], tx, ty, curved: true, clear: true };
          }
        }
      }

      return { dir: [ux0, uy0], tx, ty, curved: false, clear: false };
    }

    // 检测当前位置的地火威胁与冰洞庇护状态
    function inspectFlameStatus(x, y, flames, tick) {
      let totalRate = 0;
      let worstFlame = null;
      let insideSafeOasis = false;
      let oasisCenter = null;

      for (let i = 0; i < flames.length; i++) {
        const f = flames[i];
        const d = Math.hypot(x - f.x, y - f.y);
        if (d > f.r + 0.12) continue;

        const remHot = Math.max(0, 10 - (tick - f.start));
        const remTicks = Math.max(0, f.end - tick);
        const rate = remHot > 0 ? (f.energy * 0.1) : (f.energy / 110);

        let clearedPocket = null;
        for (let j = 0; j < extinguishedPockets.length; j++) {
          const p = extinguishedPockets[j];
          if (p.tick >= f.start && Math.hypot(x - p.x, y - p.y) <= p.r - 0.12) {
            clearedPocket = p;
            break;
          }
        }
        if (clearedPocket) {
          if ((remHot > 0 || (rate >= 0.35 && remTicks > 8)) && f.r - d > 0.35) {
            insideSafeOasis = true;
            oasisCenter = clearedPocket;
          }
          continue;
        }

        totalRate += rate;
        if (!worstFlame || rate > worstFlame.rate) {
          worstFlame = { flame: f, dist: d, remHot, remTicks, rate, distToEdge: Math.max(0, f.r - d) };
        }
      }
      return { totalRate, worstFlame, insideSafeOasis, oasisCenter };
    }

    function analyzeIncomingOrb(orb, self, effEnergy = orb.energy) {
      const sp = Math.hypot(orb.vx, orb.vy);
      if (sp < 2) return null;
      const rx = self.x - orb.x;
      const ry = self.y - orb.y;
      const rvx = self.vx - orb.vx;
      const rvy = self.vy - orb.vy;
      const tcaOrb = (rx * orb.vx + ry * orb.vy) / (sp * sp);
      if (tcaOrb < -0.05 || tcaOrb > 1.6) return null;
      const cx = orb.x + orb.vx * Math.max(0, tcaOrb);
      const cy = orb.y + orb.vy * Math.max(0, tcaOrb);
      const miss = Math.hypot(self.x - cx, self.y - cy);
      const relSq = rvx * rvx + rvy * rvy;
      const tcaRel = relSq > 1e-4 ? clamp(-(rx * rvx + ry * rvy) / relSq, 0, 1.6) : 0;
      const relMiss = Math.hypot(rx + rvx * tcaRel, ry + rvy * tcaRel);
      const blastR = Math.sqrt(effEnergy / 5);
      return { sp, tcaOrb, miss, tcaRel, relMiss, blastR };
    }

    function getSafeTargetRadius(map, notice) {
      if (notice && notice.remaining <= 165) {
        return Math.max(2.5, notice.radius - 2.3);
      }
      if (urgentNoticeRadius !== null && map.radius > urgentNoticeRadius) {
        return Math.max(2.5, urgentNoticeRadius - 2.3);
      }
      return Math.max(2.5, map.radius - 2.2);
    }

    // 60Hz 免费智能走位：岩浆/缩圈优先 + 弹道急避 + 冰洞庇护 + 高频防预判横移 + 破霜近身压制
    function computeMoveDir(self, foe, rocks, allOrbs, myShares, flames, flameStatus, map, notice, tick, wantCloseMeteor) {
      const c = map.center;
      const dCenter = Math.hypot(self.x - c.x, self.y - c.y);
      const safeR = getSafeTargetRadius(map, notice);
      const curSurf = map.at(self.x, self.y);

      let gx = 0;
      let gy = 0;
      let immediateOrbThreat = false;

      // 0. 岩浆与缩圈安全回归
      if (curSurf.kind === 'lava' || curSurf.deep || dCenter > map.radius - 1.3) {
        const inX = c.x - self.x;
        const inY = c.y - self.y;
        const len = Math.hypot(inX, inY) || 1;
        gx += (inX / len) * 58;
        gy += (inY / len) * 58;
      } else if (dCenter > safeR) {
        const inX = c.x - self.x;
        const inY = c.y - self.y;
        const len = Math.hypot(inX, inY) || 1;
        const urgency = (notice && notice.remaining < 85) ? 46 : 18;
        gx += (inX / len) * (urgency + (dCenter - safeR) * 4);
        gy += (inY / len) * (urgency + (dCenter - safeR) * 4);
      }

      // 1. 规避所有含敌方能量的火球/冰球（含静止巨型融合球）
      for (let i = 0; i < allOrbs.length; i++) {
        const o = allOrbs[i];
        const isPureMine = myOrbs.has(o.id) && myShares[o.id] === undefined;
        if (isPureMine) continue;
        const enemyShare = myShares[o.id] !== undefined ? Math.max(0, o.energy - myShares[o.id]) : o.energy;
        if (enemyShare <= 0.5) continue;

        const blastR = Math.sqrt(enemyShare / 5);
        const sp = Math.hypot(o.vx, o.vy);
        if (sp < 2) {
          if (o.kind === 'fire') {
            const dx = self.x - o.x;
            const dy = self.y - o.y;
            const d = Math.hypot(dx, dy);
            const safeOrbR = blastR + 1.8;
            if (d < safeOrbR && d > 1e-3) {
              if (d < blastR + 0.5) immediateOrbThreat = true;
              gx += (dx / d) * (safeOrbR - d) * 14;
              gy += (dy / d) * (safeOrbR - d) * 14;
            }
          }
          continue;
        }

        const info = analyzeIncomingOrb(o, self, enemyShare);
        if (!info) continue;
        const dangerR = o.kind === 'fire' ? info.blastR + 1.55 : info.blastR + 1.0;
        if (info.tcaOrb < 1.25 && info.miss < dangerR) {
          if (info.tcaOrb < 0.55 && o.kind === 'fire') immediateOrbThreat = true;
          const ux = o.vx / info.sp;
          const uy = o.vy / info.sp;
          const p1x = -uy, p1y = ux;
          const p2x = uy, p2y = -ux;
          const scoreSide = (px, py) => {
            const nx = self.x + px * 3.2;
            const ny = self.y + py * 3.2;
            let s = 0;
            const nd = Math.hypot(nx - c.x, ny - c.y);
            if (nd > safeR) s -= (nd - safeR) * 14 + 25;
            else s += Math.min(safeR - nd, 5) * 2.5;
            for (let k = 0; k < rocks.length; k++) {
              const r = rocks[k];
              if (r.bridge) continue;
              if (Math.hypot(nx - r.x, ny - r.y) < r.r + self.r + 1.1) s -= 16;
            }
            for (let k = 0; k < flames.length; k++) {
              const f = flames[k];
              if (Math.hypot(nx - f.x, ny - f.y) < f.r + 0.4) s -= 22;
            }
            const sameSide = (px * (self.x - o.x) + py * (self.y - o.y)) >= 0;
            if (sameSide && info.miss > 0.30) s += 14;
            return s;
          };
          const useP1 = scoreSide(p1x, p1y) >= scoreSide(p2x, p2y);
          const urgency = clamp(1.25 - info.tcaOrb, 0.35, 1.25) * (o.kind === 'fire' ? 32 : 14);
          gx += (useP1 ? p1x : p2x) * urgency;
          gy += (useP1 ? p1y : p2y) * urgency;
        }
      }

      if (flameStatus.insideSafeOasis && !immediateOrbThreat && flameStatus.oasisCenter &&
          curSurf.kind !== 'lava' && dCenter <= safeR + 0.5) {
        const dxO = flameStatus.oasisCenter.x - self.x;
        const dyO = flameStatus.oasisCenter.y - self.y;
        const dO = Math.hypot(dxO, dyO);
        return dO > 0.10 ? { x: dxO / dO, y: dyO / dO } : { x: 0, y: 0 };
      }

      // 2. 脱离未熄灭地火
      for (let i = 0; i < flames.length; i++) {
        const f = flames[i];
        const dx = self.x - f.x;
        const dy = self.y - f.y;
        const d = Math.hypot(dx, dy);
        if (d < f.r + 0.85) {
          let cleared = false;
          for (let j = 0; j < extinguishedPockets.length; j++) {
            const p = extinguishedPockets[j];
            if (p.tick >= f.start && Math.hypot(self.x - p.x, self.y - p.y) <= p.r - 0.14) {
              cleared = true;
              break;
            }
          }
          if (!cleared) {
            const hot = (tick - f.start < 11) ? 32 : (f.energy > 40 ? 22 : 12);
            const w = hot * (f.r + 1.0 - d);
            if (d > 1e-3) {
              gx += (dx / d) * w;
              gy += (dy / d) * w;
            } else {
              gx += (c.x - self.x) * 2;
              gy += (c.y - self.y) * 2;
            }
          }
        }
      }

      // 3. 躲避陆地高速岩石
      for (let i = 0; i < rocks.length; i++) {
        const r = rocks[i];
        if (r.bridge) continue;
        const sp = Math.hypot(r.vx, r.vy);
        if (sp > 4) {
          const ux = r.vx / sp, uy = r.vy / sp;
          const rx = self.x - r.x, ry = self.y - r.y;
          const along = rx * ux + ry * uy;
          const cross = rx * uy - ry * ux;
          if (along > -0.5 && along < sp * 0.7 + r.r + self.r && Math.abs(cross) < r.r + self.r + 1.2) {
            const sign = cross >= 0 ? 1 : -1;
            gx += uy * sign * 28;
            gy += -ux * sign * 28;
          }
        }
      }

      // 4. 战术控距 + 高频不规则变向（专门克制高速直线提前量狙击！）+ 内圈主导权
      const dx = foe.x - self.x;
      const dy = foe.y - self.y;
      const dFoe = Math.hypot(dx, dy) || 1;
      const ux = dx / dFoe;
      const uy = dy / dFoe;

      // 战术控距：面对灭火流/内圈僵局且蓝量充裕时主动压进至 4.3~5.8 格打 2 帧必中破霜陨击！
      const idealMin = wantCloseMeteor ? 4.3 : (map.radius <= 14 ? 5.2 : 7.5);
      const idealMax = wantCloseMeteor ? 5.8 : (map.radius <= 14 ? 8.8 : 12.2);

      // 25 帧快速切换横移方向，打乱对手所有线性提前量计算
      const phase = Math.floor(tick / 25);
      const strafeDir = ((phase % 2 === 0) ? 1 : -1) * (side === 0 ? 1 : -1);
      gx += -uy * strafeDir * (wantCloseMeteor ? 3.2 : 5.2);
      gy += ux * strafeDir * (wantCloseMeteor ? 3.2 : 5.2);

      if (dFoe > idealMax) {
        const pull = Math.min(11.0, (dFoe - idealMax) * 0.95 + (wantCloseMeteor ? 5.5 : 3.2));
        gx += ux * pull;
        gy += uy * pull;
      } else if (dFoe < idealMin) {
        const push = Math.min(9.5, (idealMin - dFoe) * 1.4 + 2.8);
        gx -= ux * push;
        gy -= uy * push;
      }

      // 内圈向心力：始终抢占更靠圆心的有利地形
      if (dCenter > 2.2) {
        const inPull = clamp((dCenter - 2.2) * 0.40, 0, 6.0);
        gx += ((c.x - self.x) / dCenter) * inPull;
        gy += ((c.y - self.y) / dCenter) * inPull;
      }

      // 强力绕出遮挡射界的岩石，快速打开直射火道
      const losBlk = findBlockingRock(self.x, self.y, foe.x, foe.y, 0.9, rocks, 0.22);
      if (losBlk) {
        const r = losBlk.rock;
        const sideCross = (r.x - self.x) * uy - (r.y - self.y) * ux;
        const dodgeSign = sideCross >= 0 ? -1 : 1;
        gx += -uy * dodgeSign * 10.5;
        gy += ux * dodgeSign * 10.5;
      }

      // 5. 静态陆地岩石防撞
      for (let i = 0; i < rocks.length; i++) {
        const r = rocks[i];
        if (r.bridge) continue;
        const rx = self.x - r.x;
        const ry = self.y - r.y;
        const rd = Math.hypot(rx, ry);
        const safeRockR = self.r + r.r + 1.25;
        if (rd < safeRockR && rd > 1e-4) {
          const rep = (safeRockR - rd) * 11;
          gx += (rx / rd) * rep;
          gy += (ry / rd) * rep;
        }
      }

      const len = Math.hypot(gx, gy);
      return len > 1e-4 ? { x: gx / len, y: gy / len } : { x: 0, y: 0 };
    }

    // 熔心逐浪弹 onHit：命中敌方瞬间用球自身能量零距离损耗轰向岩浆
    function makeLavaShoveOnHit(center) {
      return function onHit({ hit, host, self, world, myShares }) {
        if (hit.target !== enemy) return null;
        const foe = world[enemy];
        const amt = myShares[host] ?? self.energy;
        if (amt <= 0.2 || !foe) return null;
        const outX = foe.x - center.x;
        const outY = foe.y - center.y;
        const outLen = Math.hypot(outX, outY);
        const dir = outLen > 1e-3 ? [outX / outLen, outY / outLen] : hit.direction;
        const imp = Math.floor(amt * 10);
        if (imp < 10) return null;
        return { type: 'push', source: host, target: enemy, direction: dir, impulse: imp };
      };
    }

    return {
      hz: 60,
      onNotice({ notice, self }) {
        if (notice) urgentNoticeRadius = notice.radius;
        if (notice && self && Math.hypot(self.x - notice.center.x, self.y - notice.center.y) > notice.radius - 2.0) {
          const dx = notice.center.x - self.x;
          const dy = notice.center.y - self.y;
          const len = Math.hypot(dx, dy) || 1;
          lastMoveX = dx / len;
          lastMoveY = dy / len;
          return { type: 'move', x: lastMoveX, y: lastMoveY };
        }
        return null;
      },
      onTick({ tick, self, world, myShares, map, notice }) {
        const slot = tick % 60;
        budgetUsed -= budgetRing[slot];
        budgetRing[slot] = 0;

        let usedNow = 1;
        const avail = () => BUDGET_LIMIT - budgetUsed - usedNow - 6;
        const hardAvail = () => BUDGET_LIMIT - budgetUsed - usedNow - 2;

        const foe = world[enemy];
        if (!self || !foe) {
          budgetRing[slot] = usedNow;
          budgetUsed += usedNow;
          return null;
        }
        if (lastFoeHp !== null && foe.hp < lastFoeHp - 0.05) {
          lastFoeDmgTick = tick;
        }
        lastFoeHp = foe.hp;

        if (urgentNoticeRadius !== null && map.radius <= urgentNoticeRadius) {
          urgentNoticeRadius = null;
        }

        while (extinguishedPockets.length && extinguishedPockets[0].until <= tick) {
          extinguishedPockets.shift();
        }
        while (myFlames.length && tick - myFlames[0].start > 25) {
          myFlames.shift();
        }
        while (pendingOrbs.length && tick - pendingOrbs[0].bornTick > 3) {
          pendingOrbs.shift();
        }

        const rocks = [];
        const allOrbs = [];
        const flames = [];
        const frosts = [];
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
          } else if (obj.kind === 'frost') {
            frosts.push({ id, ...obj });
          }
        }

        // 侦测对手是否高频使用寒霜灭火（用于自动切换破霜陨石穿甲体系！）
        for (let i = 0; i < frosts.length; i++) {
          const fr = frosts[i];
          if (fr.start === tick - 1) {
            const overlapsMyFlame = myFlames.some(mf =>
              tick - mf.start <= 8 && Math.hypot(fr.x - mf.x, fr.y - mf.y) < mf.r + fr.r
            );
            const isMyPocket = extinguishedPockets.some(p =>
              Math.abs(p.tick - fr.start) <= 1 && Math.hypot(p.x - fr.x, p.y - fr.y) < 0.5
            );
            if (overlapsMyFlame && !isMyPocket) {
              enemyExtinguishCount++;
            }
          }
        }

        for (let i = 0; i < newlyAppearedOrbs.length; i++) {
          const o = newlyAppearedOrbs[i];
          if (myShares[o.id] !== undefined) {
            if (myShares[o.id] > 0) {
              myOrbs.set(o.id, {
                kind: o.kind,
                role: 'attack',
                bornTick: tick,
                guides: 0,
                curved: false,
                fused: true
              });
            }
            continue;
          }
          let bestIdx = -1;
          let bestErr = 1.6;
          for (let j = 0; j < pendingOrbs.length; j++) {
            const p = pendingOrbs[j];
            if (p.kind !== o.kind) continue;
            const dtSec = (tick - p.bornTick) * DT;
            const ex = p.x + p.vx * dtSec;
            const ey = p.y + p.vy * dtSec;
            const posErr = Math.hypot(o.x - ex, o.y - ey);
            const velErr = Math.hypot(o.vx - p.vx, o.vy - p.vy);
            if (posErr < bestErr && velErr < 6.0) {
              bestErr = posErr;
              bestIdx = j;
            }
          }
          if (bestIdx >= 0) {
            const matched = pendingOrbs.splice(bestIdx, 1)[0];
            myOrbs.set(o.id, {
              kind: o.kind,
              role: matched.role,
              bornTick: matched.bornTick,
              guides: 0,
              curved: matched.curved,
              fused: false
            });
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
        let simMP = self.mp;
        let simHP = self.hp;
        let aliasSeq = 0;
        const nextAlias = (prefix) => '$' + prefix + (++aliasSeq);

        const addAct = (req, costMp = 0, urgent = false) => {
          const rem = urgent ? hardAvail() : avail();
          if (rem <= 0) return false;
          if (costMp > simMP + 1e-9) return false;
          actions.push(req);
          usedNow++;
          if (costMp > 0) simMP = Math.max(0, Math.round((simMP - costMp) * 10) / 10);
          return true;
        };

        const bloodGain = (needMp) => {
          if (hardAvail() <= 0 || needMp <= 0 || simHP <= 10) return false;
          const room = Math.floor(self.maxMP - simMP);
          const want = Math.min(room, Math.ceil(needMp));
          const maxSpend = Math.floor(simHP - 5);
          const gain = Math.min(want, Math.floor(maxSpend / 2));
          if (gain <= 0) return false;
          const spend = gain * 2;
          actions.push({ type: 'exchange', from: 'hp', amount: spend });
          usedNow++;
          simHP -= spend;
          simMP += gain;
          return true;
        };

        // ============================================================
        // 优先级 1：踏浆瞬救！（落入岩浆立刻当帧凝冰垫脚 + 向心反推回台！）
        // ============================================================
        const curSurf = map.at(self.x, self.y);
        if (curSurf.kind === 'lava' && tick - lastLavaSaveTick >= 4) {
          const saveEnergy = 2;
          const saveCost = createCost(saveEnergy);
          if (simMP < saveCost && simHP > 10) bloodGain(saveCost - simMP);
          if (simMP >= saveCost && hardAvail() >= 2) {
            const al = nextAlias('sav');
            if (addAct({ type: 'create', source: me, kind: 'ice', energy: saveEnergy, size: 1, hz: 0, as: al, label: '踏浆凝冰' }, saveCost, true)) {
              addAct({ type: 'release', target: al, amount: saveEnergy }, 0, true);
              extinguishedPockets.push({ x: self.x, y: self.y, r: Math.sqrt(saveEnergy / 5), tick, until: tick + 120 });
              lastLavaSaveTick = tick;
            }
          }
          const c = map.center;
          const outLen = Math.hypot(self.x - c.x, self.y - c.y) || 1;
          const outX = (self.x - c.x) / outLen;
          const outY = (self.y - c.y) / outLen;
          const vOut = self.vx * outX + self.vy * outY;
          if (vOut > 2.5 && hardAvail() >= 1) {
            const imp = clamp(Math.ceil((vOut + 6) * 10), 25, 110);
            const pCost = pushCost(self, self, self, imp);
            if (simMP >= pCost) {
              addAct({ type: 'push', source: me, target: me, direction: [-outX, -outY], impulse: imp }, pCost, true);
            }
          }
        }

        // ============================================================
        // 优先级 2：瞬霜灭火！（次帧仅耗 2.0 MP 瞬间熄灭脚下任意高伤地火！）
        // ============================================================
        const flameStatus = inspectFlameStatus(self.x, self.y, flames, tick);
        const needExt = flameStatus.worstFlame &&
          flameStatus.totalRate >= 0.35 &&
          ((flameStatus.worstFlame.remHot >= 1 && flameStatus.worstFlame.distToEdge >= 0.12) ||
           (flameStatus.worstFlame.remTicks >= 12 && flameStatus.worstFlame.distToEdge >= 0.65));
        if (needExt && tick - lastExtinguishTick >= 1 && hardAvail() >= 2) {
          const extEnergy = 1;
          const extCost = createCost(extEnergy);
          if (simMP < extCost && flameStatus.totalRate >= 1.2 && simHP > 14) bloodGain(extCost - simMP);
          if (simMP >= extCost) {
            const al = nextAlias('ext');
            if (addAct({ type: 'create', source: me, kind: 'ice', energy: extEnergy, size: 1, hz: 0, as: al, label: '瞬霜灭火' }, extCost, true)) {
              addAct({ type: 'release', target: al, amount: extEnergy }, 0, true);
              extinguishedPockets.push({ x: self.x, y: self.y, r: Math.sqrt(extEnergy / 5), tick, until: tick + 120 });
              lastExtinguishTick = tick;
              flameStatus.totalRate = 0;
              flameStatus.insideSafeOasis = flameStatus.worstFlame.remHot > 1 && flameStatus.worstFlame.distToEdge > 0.32;
              flameStatus.oasisCenter = extinguishedPockets[extinguishedPockets.length - 1];
            }
          }
        }

        // ============================================================
        // 优先级 3：帧级精准引爆我方火球（最近点拐点 1 帧瞬爆 + 融冰处决）
        // ============================================================
        const foeSurf = map.at(foe.x, foe.y);
        const foeDistCenter = Math.hypot(foe.x - map.center.x, foe.y - map.center.y);
        const foeOnLavaIce = foeSurf.kind === 'ice' && foeDistCenter > map.radius;

        for (let i = 0; i < myActiveOrbs.length; i++) {
          const o = myActiveOrbs[i];
          if (o.kind !== 'fire' || o.meta.role === 'shove') continue;
          const amt = myShares[o.id] ?? o.energy;
          if (amt <= 0.05) continue;

          const dSelf = dist(o, self);
          const rFull = Math.sqrt(amt / 5);
          if (dSelf < rFull + 0.05 && foe.hp > amt * 0.9) continue;

          const dNow = dist(o, foe);
          const nextOx = o.x + o.vx * DT;
          const nextOy = o.y + o.vy * DT;
          const nextFx = foe.x + foe.vx * DT;
          const nextFy = foe.y + foe.vy * DT;
          const dNext = Math.hypot(nextOx - nextFx, nextOy - nextFy);

          const willExit = nextOx < map.bounds.left + 0.1 || nextOx > map.bounds.right - 0.1 ||
                           nextOy < map.bounds.top + 0.1 || nextOy > map.bounds.bottom - 0.1;
          const willHitRock = rocks.some(r => Math.hypot(nextOx - r.x, nextOy - r.y) < r.r + o.radius + 0.08);
          const willHitIce = enemyOrbs.some(eo => eo.kind === 'ice' &&
            Math.hypot(nextOx - (eo.x + eo.vx * DT), nextOy - (eo.y + eo.vy * DT)) < eo.radius + o.radius + 0.14);

          let shouldDet = false;
          if (dNow <= 0.68) {
            shouldDet = true;
          } else if (dNow < rFull - 0.10 && dNext >= dNow - 0.02) {
            shouldDet = true;
          } else if ((willExit || willHitRock || willHitIce || foeOnLavaIce) && dNow < rFull + 0.05) {
            shouldDet = true;
          }

          if (shouldDet && hardAvail() >= 1) {
            if (addAct({ type: 'release', target: o.id, amount: amt }, 0, true)) {
              myFlames.push({ x: o.x, y: o.y, r: rFull, start: tick, energy: amt });
            }
          }
        }

        // ============================================================
        // 优先级 4：瞬发偏转弹反（对走位难以避开的敌方高能火球低耗偏转）
        // ============================================================
        if (tick - lastDeflectTick >= 14 && simMP >= 14 && avail() >= 1) {
          let worst = null;
          let worstUrg = -1;
          for (let i = 0; i < enemyOrbs.length; i++) {
            const o = enemyOrbs[i];
            if (o.kind !== 'fire' || o.energy < 10 || deflectedIds.has(o.id)) continue;
            const info = analyzeIncomingOrb(o, self);
            if (!info) continue;
            if (info.tcaOrb >= 0.08 && info.tcaOrb <= 0.38 && info.miss < info.blastR + 0.28 && info.relMiss < info.blastR + 0.12) {
              if (dist(self, o) > 19) continue;
              const urg = o.energy / Math.max(0.10, info.tcaOrb);
              if (urg > worstUrg) {
                worstUrg = urg;
                worst = { orb: o, info };
              }
            }
          }
          if (worst) {
            const o = worst.orb;
            const info = worst.info;
            const ux = o.vx / info.sp;
            const uy = o.vy / info.sp;
            const cross = (self.x - o.x) * uy - (self.y - o.y) * ux;
            const dirX = cross >= 0 ? -uy : uy;
            const dirY = cross >= 0 ? ux : -ux;
            const needDv = Math.min(14, (info.blastR + 1.25 - info.miss) / Math.max(0.10, info.tcaOrb) + 2.5);
            const imp = clamp(Math.ceil(needDv * o.mass), 10, 40);
            const pCost = pushCost(self, self, o, imp);
            if (pCost <= simMP && pCost <= o.energy * 1.0 && pCost <= 15) {
              if (addAct({ type: 'push', source: me, target: o.id, direction: [dirX, dirY], impulse: imp }, pCost, true)) {
                deflectedIds.add(o.id);
                lastDeflectTick = tick;
              }
            }
          }
        }

        // ============================================================
        // 优先级 5：末段瞬时制导（1 帧瞬间急拐，锁死闪避与弹反！）
        // ============================================================
        if (tick - lastGuideTick >= 4 && simMP >= 8 && avail() >= 1) {
          for (let i = 0; i < myActiveOrbs.length; i++) {
            const o = myActiveOrbs[i];
            if (o.kind !== 'fire' || o.meta.role !== 'attack' || o.meta.guides >= 2 || o.mass > 6) continue;
            if (tick - o.meta.bornTick < 2) continue;
            const sp = Math.hypot(o.vx, o.vy);
            if (sp < 15) continue;
            const dMe = dist(self, o);
            if (dMe > 24) continue;

            const rx = foe.x - o.x;
            const ry = foe.y - o.y;
            const dFoe = Math.hypot(rx, ry);
            if (dFoe < 1.7 || dFoe > 22) continue;

            const ux = o.vx / sp;
            const uy = o.vy / sp;
            const tca = (rx * ux + ry * uy) / sp;
            if (tca < 0.04 || tca > 0.38) continue;

            if (o.meta.curved && findBlockingRock(o.x, o.y, foe.x, foe.y, o.radius, rocks, 0.12)) {
              continue;
            }

            const predX = clamp(foe.x + foe.vx * tca * 0.85, map.bounds.left + 1.5, map.bounds.right - 1.5);
            const predY = clamp(foe.y + foe.vy * tca * 0.85, map.bounds.top + 1.5, map.bounds.bottom - 1.5);
            const futureX = o.x + o.vx * tca;
            const futureY = o.y + o.vy * tca;
            const errX = predX - futureX;
            const errY = predY - futureY;
            const errDist = Math.hypot(errX, errY);

            const rFlame = Math.sqrt((myShares[o.id] ?? o.energy) / 5);
            if (errDist < Math.min(0.65, rFlame * 0.44)) continue;
            if (findBlockingRock(o.x, o.y, predX, predY, o.radius, rocks, 0.08)) continue;

            const reqDv = errDist / Math.max(0.05, tca);
            const imp = clamp(Math.ceil(reqDv * o.mass), 8, 42);
            const pCost = pushCost(self, self, o, imp);
            if (pCost <= simMP && pCost <= 14.0) {
              if (addAct({ type: 'push', source: me, target: o.id, direction: [errX, errY], impulse: imp }, pCost, true)) {
                o.meta.guides++;
                o.meta.curved = false;
                lastGuideTick = tick;
                break;
              }
            }
          }
        }

        // ============================================================
        // 优先级 6：精准熔心逐浪推（仅当对手真正在可推入岩浆的致命边缘时出手，绝不浪费魔力！）
        // ============================================================
        const dMeFoe = dist(self, foe);
        const foeOnIce = frosts.some(fr => dist(foe, fr) <= fr.r + 0.1);
        const edgeMargin = foeOnIce ? 3.4 : 1.65;
        const collapseTrap = notice && notice.remaining <= 25 && foeDistCenter >= notice.radius - 2.0;
        const foeKillableByLava = foeDistCenter > map.radius - 0.2 ||
                                  foeDistCenter >= map.radius - edgeMargin ||
                                  collapseTrap;

        if (foeKillableByLava && tick - lastShoveTick >= 35 && avail() >= 2) {
          const outLen = foeDistCenter || 1;
          const outX = (foe.x - map.center.x) / outLen;
          const outY = (foe.y - map.center.y) / outLen;

          if (dMeFoe <= 10.5 && simMP >= 36) {
            const imp = 100;
            const pCost = pushCost(self, self, foe, imp);
            if (simMP >= pCost + 4) {
              if (addAct({ type: 'push', source: me, target: enemy, direction: [outX, outY], impulse: imp }, pCost)) {
                lastShoveTick = tick;
              }
            }
          } else if (simMP >= 42 && dMeFoe <= 26) {
            const eShove = 6;
            const mShove = eShove / 5;
            const rShove = 0.5 * Math.sqrt(mShove);
            const spShove = 58;
            const impShove = Math.ceil(spShove * mShove);
            const totalCost = createCost(eShove) + pushCost(self, self, self, impShove);
            const aim = solveAim(self, null, spShove, foe, rocks, allOrbs, rShove, map);
            if (aim.clear && simMP >= totalCost + 4 && !allOrbs.some(o => o.kind === 'fire' && dist(o, self) < o.radius + 1.8)) {
              const al = nextAlias('shv');
              if (addAct({
                type: 'create',
                source: me,
                kind: 'fire',
                energy: eShove,
                size: 1,
                hz: 0,
                as: al,
                label: '熔心逐浪弹',
                onHit: makeLavaShoveOnHit(map.center)
              }, createCost(eShove))) {
                addAct({ type: 'push', source: me, target: al, direction: aim.dir, impulse: impShove }, pushCost(self, self, self, impShove));
                pendingOrbs.push({
                  kind: 'fire',
                  role: 'shove',
                  x: self.x,
                  y: self.y,
                  vx: aim.dir[0] * (impShove / mShove),
                  vy: aim.dir[1] * (impShove / mShove),
                  bornTick: tick,
                  curved: aim.curved
                });
                lastShoveTick = tick;
                lastShotTick = tick;
              }
            }
          }
        }

        // ============================================================
        // 优先级 7：破霜陨石（反灭火/破僵局穿甲！近距 4.2~7.5 格 2~4 帧必中，冰无法熄灭且极难偏转！）
        // ============================================================
        const quietTooLong = tick - lastFoeDmgTick >= 240;
        const isExtinguisherFoe = enemyExtinguishCount >= 1 || (map.radius <= 9 && quietTooLong);
        const wantCloseMeteor = isExtinguisherFoe && simMP >= 42 && !foeOnLavaIce;

        if (isExtinguisherFoe && dMeFoe <= 11.5 && dMeFoe >= 3.8 && tick - lastRockShotTick >= 30 && avail() >= 2) {
          const rockE = foe.hp <= 5 ? Math.max(4, Math.ceil(foe.hp)) : (simMP >= 64 ? 8 : 5);
          const rockR = 1.25 * Math.sqrt(rockE / 20);
          // 贴脸（<=6.5 格）仅需 23 u/s（即使对手全速逃跑仍吃满 rockE 伤害，2~4 帧必中！），中距提速至 28 u/s
          const rockSp = dMeFoe <= 6.8 ? 23 : 28;
          const spawnD = self.r + rockR + 0.2;
          const tFlight = Math.max(0.02, (dMeFoe - spawnD - foe.r) / rockSp);
          const leadT = Math.min(tFlight, 0.45) * 0.90;
          const predX = clamp(foe.x + foe.vx * leadT, map.bounds.left + 1.5, map.bounds.right - 1.5);
          const predY = clamp(foe.y + foe.vy * leadT, map.bounds.top + 1.5, map.bounds.bottom - 1.5);
          const rdx = predX - self.x;
          const rdy = predY - self.y;
          const rLen = Math.hypot(rdx, rdy) || 1;
          const rux = rdx / rLen;
          const ruy = rdy / rLen;
          const spawnX = self.x + spawnD * rux;
          const spawnY = self.y + spawnD * ruy;

          const spawnValid = insideBounds(spawnX, spawnY, rockR, map.bounds, 0.06) &&
            Math.hypot(spawnX - foe.x, spawnY - foe.y) >= rockR + foe.r + 0.08 &&
            !rocks.some(rk => Math.hypot(spawnX - rk.x, spawnY - rk.y) < rockR + rk.r + 0.08) &&
            !findBlockingRock(spawnX, spawnY, predX, predY, rockR, rocks, 0.12);

          if (spawnValid) {
            const imp = Math.ceil(rockSp * rockE);
            const cCreate = createCost(rockE);
            const cPush = pushCost(self, self, { x: spawnX, y: spawnY }, imp);
            const totalCost = cCreate + cPush;
            const reserveMp = foe.hp <= rockE ? 0 : 4.0;
            if (simMP >= totalCost + reserveMp) {
              const al = nextAlias('rk');
              if (addAct({
                type: 'create',
                source: me,
                kind: 'rock',
                energy: rockE,
                dx: rux,
                dy: ruy,
                hz: 0,
                as: al,
                label: '破霜陨石'
              }, cCreate)) {
                addAct({ type: 'push', source: me, target: al, direction: [rux, ruy], impulse: imp }, cPush);
                lastRockShotTick = tick;
                lastShotTick = tick;
              }
            }
          }
        }

        // ============================================================
        // 优先级 8：星陨极速炎主攻循环（同帧 create+push 零前摇瞬发 50~66 u/s 爆炎！）
        // ============================================================
        const activeAttackOrbs = myActiveOrbs.filter(o => o.kind === 'fire' && o.meta.role === 'attack' && !o.meta.fused).length;
        const nearFireOrb = allOrbs.some(o => o.kind === 'fire' && dist(o, self) < o.radius + 2.0);
        const shotCooldown = foeOnLavaIce ? 12 : (dMeFoe <= 11 ? 18 : 22);

        // 若正准备贴身打破霜陨石且距离足够近（<=8 格），把蓝留给高效率的破霜陨石，别急着用火球打在冰上！
        const saveMpForMeteor = isExtinguisherFoe && dMeFoe <= 8.5 && !foeOnLavaIce && simMP < 68;
        if (!saveMpForMeteor && !nearFireOrb && activeAttackOrbs < 2 && tick - lastShotTick >= shotCooldown && avail() >= 2) {
          let energy = 12;
          let targetSp = 54;
          let label = '星陨极速炎';

          if (foeOnLavaIce) {
            energy = 5;
            targetSp = 68;
            label = '熔冰炽矢';
          } else if (foe.hp <= 10) {
            energy = 9;
            targetSp = 62;
            label = '星陨斩杀炎';
          } else if (isExtinguisherFoe) {
            // 面对灭火流：若穿甲陨石在冷却或距远，改用高能量高初速（E=14, 54 u/s）压榨其单帧炽热伤害与蓝量
            energy = 14;
            targetSp = 52;
            label = '星陨破防炎';
          } else if (simMP >= 72 && dMeFoe <= 16) {
            energy = 16;
            targetSp = 48;
            label = '星陨炽爆炎';
          } else if (dMeFoe <= 10) {
            energy = 12;
            targetSp = 60;
          } else if (dMeFoe > 18) {
            energy = 10;
            targetSp = 58;
          }

          const mass = energy / 5;
          const orbR = 0.5 * Math.sqrt(mass);
          const imp = Math.ceil(targetSp * mass);
          const cCreate = createCost(energy);
          const cPush = pushCost(self, self, self, imp);
          const totalCost = cCreate + cPush;
          const reserveMp = (foe.hp <= energy) ? 0 : 4.0;

          // 先确认弹道清晰，再决定是否小额燃血斩杀，杜绝空烧血量！
          const aim = solveAim(self, null, imp / mass, foe, rocks, allOrbs, orbR, map);
          if (aim.clear) {
            if (foe.hp <= 12 && simMP < totalCost && (totalCost - simMP) <= 4 && simHP > 30) {
              bloodGain(totalCost - simMP);
            }
            if (simMP >= totalCost + reserveMp) {
              const al = nextAlias('atk');
              if (addAct({
                type: 'create',
                source: me,
                kind: 'fire',
                energy,
                size: 1,
                hz: 0,
                as: al,
                label
              }, cCreate)) {
                if (addAct({ type: 'push', source: me, target: al, direction: aim.dir, impulse: imp }, cPush)) {
                  pendingOrbs.push({
                    kind: 'fire',
                    role: 'attack',
                    x: self.x,
                    y: self.y,
                    vx: aim.dir[0] * (imp / mass),
                    vy: aim.dir[1] * (imp / mass),
                    bornTick: tick,
                    curved: aim.curved
                  });
                  lastShotTick = tick;
                }
              }
            }
          }
        }

        // ============================================================
        // 优先级 9：按需更新免费移动向量（遇到超高速敌球 1 帧极速响应！）
        // ============================================================
        if (avail() >= 1) {
          const mv = computeMoveDir(self, foe, rocks, allOrbs, myShares, flames, flameStatus, map, notice, tick, wantCloseMeteor);
          const dot = mv.x * lastMoveX + mv.y * lastMoveY;
          let supersonicThreat = false;
          let normalThreat = false;
          for (let i = 0; i < enemyOrbs.length; i++) {
            const o = enemyOrbs[i];
            const inf = analyzeIncomingOrb(o, self);
            if (inf && inf.tcaOrb < 0.70 && inf.miss < inf.blastR + 1.3) {
              normalThreat = true;
              if (inf.sp >= 55 && inf.tcaOrb < 0.35) supersonicThreat = true;
            }
          }
          const urgentMove = curSurf.kind === 'lava' || flameStatus.totalRate > 0 || flameStatus.insideSafeOasis || normalThreat;
          const interval = supersonicThreat ? 1 : (urgentMove ? 2 : 5);
          const needMove = (tick === 0) ||
                           (dot < 0.92 && tick - lastMoveTick >= interval) ||
                           (tick - lastMoveTick >= 15);
          if (needMove) {
            if (addAct({ type: 'move', x: mv.x, y: mv.y }, 0, urgentMove)) {
              lastMoveX = mv.x;
              lastMoveY = mv.y;
              lastMoveTick = tick;
            }
          }
        }

        budgetRing[slot] = usedNow;
        budgetUsed += usedNow;
        return actions.length ? actions : null;
      }
    };
  }
};
