// 角色名：折跃星陨 (92 HP / 90 MP) · 熔心圆庭 v0.1.7 中场终极版
// 原创魔法体系：
// 1. 折跃星针 & 回星折跃：创建 1 能量冰球并就地释放 0.9 能量，将质量压低至 0.02（半径 0.071），
//    实现 1 帧跨场定点投送；直线遇岩自动切换 2 帧「回星」折线绕石，彻底杜绝满蓝受阻卡死。
// 2. 多层星陨炎（装甲地火）：信标抵达敌方脚下后当帧生成 12~19 能量火球并按 FIFO 分层释放
//    （6~9 层 0.9~1.1 护甲层 + 高能主核），一击击穿单层灭火防线。
// 3. 折跃瞬陨 & 贴脸瞬陨（迎面/推浆零窗破甲岩击）：侦测到对手使用多层冰灭火后立刻切入近中距，
//    优先在敌方移动迎面（缩圈期优先圆心内侧兼顾推入岩浆！）贴脸 0.12~0.45 格（小于 0.76 格折光最小生成间隙）
//    当帧生岩并按精确相对闭合速度推击，25~45 MP 稳定打出 5~8 点不可格挡、不可灭火的纯实体伤害。
// 4. 60Hz 亚格地火镜像 & 精确逐格瞬霜湮灭：内置与裁判完全同构的 Q=4 亚格地火/冰面抵消状态机，
//    提前预演本帧位移落点所在精确 0.25×0.25 小格，仅消耗 2~4 MP（0.1~0.2/层）当帧零伤清零落点残余火层；
//    配合 2 MP「折光石盾」、1.2 MP「星针反劫」、落浆当帧「踏浆凝冰」与同帧共享魔力账本，实现零失误闭环。
'use strict';

module.exports = {
  name: '折跃星陨',
  hp: 50,
  create(side) {
    const me = side === 0 ? 'blue' : 'amber';
    const enemy = side === 0 ? 'amber' : 'blue';

    const DT = 1 / 60;
    const BUDGET_LIMIT = 114;
    const NEEDLE_MASS = 0.02;
    const NEEDLE_R = 0.5 * Math.sqrt(NEEDLE_MASS); // ~0.07071

    // =========================================================================
    // 1. 滚动 60 帧预算精确追踪 + 同帧实时魔力/生命/新增岩石同步账本（彻底杜绝跨回调余额不足！）
    // =========================================================================
    const budgetRing = new Array(60).fill(0);
    let budgetUsed = 0;
    let lastBudgetTick = -1;

    function advanceBudgetTo(tick) {
      if (lastBudgetTick < 0) lastBudgetTick = tick - 1;
      for (let t = lastBudgetTick + 1; t <= tick; t++) {
        const s = t % 60;
        budgetUsed -= budgetRing[s];
        budgetRing[s] = 0;
      }
      lastBudgetTick = tick;
    }

    function chargeBudget(tick, n) {
      advanceBudgetTo(tick);
      const s = tick % 60;
      budgetRing[s] += n;
      budgetUsed += n;
    }

    let liveSyncTick = -1;
    let liveMp = 0;
    let liveHp = 0;
    let sameTickRocks = [];

    function syncLive(tick, meObj) {
      if (liveSyncTick !== tick) {
        liveSyncTick = tick;
        liveMp = meObj.mp;
        liveHp = meObj.hp;
        sameTickRocks = [];
      }
    }

    function spendLiveMp(cost) {
      if (cost > 0) liveMp = Math.max(0, Math.round((liveMp - cost) * 10) / 10);
    }

    // =========================================================================
    // 2. 与裁判完全同构的 Q=4 亚格地火/冰面抵消状态机（100% 精准掌握每一小格真实残余火层！）
    // =========================================================================
    const Q = 4;
    const HOT_TICKS = 10;
    const HOT_RATE = 11;
    const FIELD_TICKS = 120;
    const cellKey = (cx, cy) => cy * 512 + cx;
    const groundCells = new Map();
    const seenFieldIds = new Set();

    function rowLeft(row, t) {
      return row.end - t + (HOT_RATE - 1) * Math.max(0, Math.min(row.end, row.start + HOT_TICKS) - t);
    }

    function rowUntil(start, t, energyUnits) {
      const early = Math.max(0, start + HOT_TICKS - t);
      return t + Math.min(early, energyUnits / HOT_RATE) + Math.max(0, energyUnits - early * HOT_RATE);
    }

    function mirrorLayField(kind, x, y, r, start, energy) {
      const end = start + FIELD_TICKS;
      const tick = start;
      const fx0 = Math.floor(x * Q);
      const fy0 = Math.floor(y * Q);
      const yMin = Math.floor((y - r) * Q);
      const yMax = Math.floor((y + r) * Q);
      const xMin = Math.floor((x - r) * Q);
      const xMax = Math.floor((x + r) * Q);
      for (let cy = yMin; cy <= yMax; cy++) {
        for (let cx = xMin; cx <= xMax; cx++) {
          if (Math.hypot((cx + 0.5) / Q - x, (cy + 0.5) / Q - y) > r && (cx !== fx0 || cy !== fy0)) continue;
          const id = cellKey(cx, cy);
          const prev = groundCells.get(id);
          const existing = prev ? prev.filter(row => row.end > tick) : [];
          const next = { kind, start, end, energy };
          for (let i = 0; i < existing.length; i++) {
            const row = existing[i];
            if (row.kind === kind || next.end <= tick) continue;
            const oldU = rowLeft(row, tick);
            const freshU = rowLeft(next, tick);
            row.end = rowUntil(row.start, tick, Math.max(0, oldU - freshU));
            next.end = rowUntil(next.start, tick, Math.max(0, freshU - oldU));
          }
          if (next.end > tick) existing.push(next);
          if (existing.length) groundCells.set(id, existing);
          else groundCells.delete(id);
        }
      }
    }

    function queryCellFire(cx, cy, tick) {
      const rows = groundCells.get(cellKey(cx, cy));
      if (!rows) return { layers: 0, dmgNow: 0, maxRemHot: 0, hasIce: false };
      let layers = 0;
      let dmgNow = 0;
      let maxRemHot = 0;
      let hasIce = false;
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (row.start > tick || row.end <= tick) continue;
        if (row.kind === 'ice') {
          hasIce = true;
          continue;
        }
        layers++;
        const remHot = Math.max(0, row.start + HOT_TICKS - tick);
        if (remHot > maxRemHot) maxRemHot = remHot;
        const rate = tick - row.start < HOT_TICKS ? HOT_RATE : 1;
        const frac = Math.min(1, row.end - tick);
        dmgNow += (2 * row.energy * rate * frac) / 220;
      }
      return { layers, dmgNow, maxRemHot, hasIce };
    }

    // 战场状态与记忆
    const myOrbs = new Map();
    const knownOrbIds = new Set();
    const myFrostZones = []; // { x, y, tick }
    const myFlames = []; // { x, y, r, start, energy }
    const deflectedIds = new Set();
    const yeetedNeedles = new Set();
    const counteredRocks = new Set();
    const pendingOrbs = [];

    let enemyMultiExtinguish = 0;
    let enemySingleExtinguish = 0;
    let flameAttacksSent = 0;
    let lastFlameEnergy = 0;
    let flameWindowDmg = 0;
    let flameWindowUntil = -1;
    let lastRockSlamHitTick = 0;
    let lastFoeHp = null;
    let lastFoeDmgTick = 0;
    let lastMoveX = 0;
    let lastMoveY = 0;
    let lastMoveTick = -100;
    let lastNeedleTick = -100;
    let lastDirectShotTick = -100;
    let lastDeflectTick = -100;
    let lastLavaSaveTick = -100;
    let lastShoveTick = -100;
    let lastShieldTick = -100;
    let lastRockClearTick = -100;
    let urgentNoticeRadius = null;

    function dist(a, b) {
      return Math.hypot(a.x - b.x, a.y - b.y);
    }

    function clamp(v, lo, hi) {
      return v < lo ? lo : v > hi ? hi : v;
    }

    function createCost(caster, source, energy, size = 1) {
      const local = energy * 10 * size * size;
      const loss = Math.ceil(local * dist(source, caster) / 20);
      return Math.ceil((local + loss) * 2) / 10;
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

    // 精确预演本帧角色移动后的落点（与 engine/world.js motion() 完全一致）
    function predictNextPos(self, moveDir, onIce, bounds) {
      const moving = moveDir && (moveDir.x || moveDir.y);
      const inertia = onIce ? 4 : 1;
      const drag = onIce ? 0.25 : 1;
      const response = moving ? 7 / inertia : 5 * drag;
      const steer = 1 - Math.exp(-response * DT);
      let vx = self.vx + ((moving ? moveDir.x * 7 : 0) - self.vx) * steer;
      let vy = self.vy + ((moving ? moveDir.y * 7 : 0) - self.vy) * steer;
      const sp = Math.hypot(vx, vy);
      if (sp > 12) {
        vx = (vx / sp) * 12;
        vy = (vy / sp) * 12;
      }
      return {
        x: clamp(self.x + vx * DT, bounds.left + self.r, bounds.right - self.r),
        y: clamp(self.y + vy * DT, bounds.top + self.r, bounds.bottom - self.r),
        vx,
        vy
      };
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

    function findBlockingRock(ax, ay, bx, by, projR, rocks, extraMargin = 0.10) {
      let first = null;
      let bestT = Infinity;
      for (let i = 0; i < rocks.length; i++) {
        const r = rocks[i];
        const info = segClosest(r.x, r.y, ax, ay, bx, by);
        if (info.d < r.r + projR + extraMargin && info.t > 0.005 && info.t < 0.995 && info.t < bestT) {
          bestT = info.t;
          first = { rock: r, ...info };
        }
      }
      return first;
    }

    function needleHitsEnemyFire(ax, ay, bx, by, enemyOrbs) {
      for (let i = 0; i < enemyOrbs.length; i++) {
        const eo = enemyOrbs[i];
        if (eo.kind !== 'fire') continue;
        const info = segClosest(eo.x + eo.vx * DT * 0.5, eo.y + eo.vy * DT * 0.5, ax, ay, bx, by);
        if (info.d < eo.radius + NEEDLE_R + 0.25) return true;
      }
      return false;
    }

    // 1 帧直达或 2 帧「回星」绕石路线规划
    function planNeedleRoute(from, to, rocks, enemyOrbs, bounds) {
      const directBlk = findBlockingRock(from.x, from.y, to.x, to.y, NEEDLE_R, rocks, 0.08);
      const directFire = needleHitsEnemyFire(from.x, from.y, to.x, to.y, enemyOrbs);
      if (!directBlk && !directFire) {
        return { direct: true, target: to };
      }

      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const d = Math.hypot(dx, dy) || 1;
      const px = -dy / d;
      const py = dx / d;

      let bestWp = null;
      let bestLen = Infinity;
      for (const frac of [0.5, 0.35, 0.65]) {
        const bx = from.x + dx * frac;
        const by = from.y + dy * frac;
        for (const off of [2.5, -2.5, 4.5, -4.5, 7.0, -7.0, 10.0, -10.0]) {
          const wx = bx + px * off;
          const wy = by + py * off;
          if (!insideBounds(wx, wy, NEEDLE_R + 0.2, bounds, 0.2)) continue;
          if (rocks.some(r => Math.hypot(wx - r.x, wy - r.y) < r.r + NEEDLE_R + 0.3)) continue;
          if (findBlockingRock(from.x, from.y, wx, wy, NEEDLE_R, rocks, 0.10)) continue;
          if (findBlockingRock(wx, wy, to.x, to.y, NEEDLE_R, rocks, 0.10)) continue;
          if (needleHitsEnemyFire(from.x, from.y, wx, wy, enemyOrbs)) continue;
          const totalLen = Math.hypot(wx - from.x, wy - from.y) + Math.hypot(to.x - wx, to.y - wy);
          if (totalLen < bestLen) {
            bestLen = totalLen;
            bestWp = { x: wx, y: wy };
          }
        }
        if (bestWp) break;
      }
      if (bestWp) return { direct: false, waypoint: bestWp, target: to };
      return null;
    }

    // 为「折跃瞬陨」寻找最优信标落点：优先【敌方迎面方向】（极大降低推力能耗！）+ 【圆心内侧】（顺手将对手轰入岩浆！）+ 距离我方近！
    function findNeedleRockDropPos(foePred, rockE, selfPos, rocks, map) {
      const rockR = 1.25 * Math.sqrt(rockE / 20);
      const spawnOffset = NEEDLE_R + rockR + 0.2;
      // 预留 0.24 格安全缝：防敌方次帧走近导致重叠，同时远小于折光最小生成间隙 0.76 格（100% 不可格挡！）
      const needleDist = foePred.r + rockR + spawnOffset + 0.24;
      const c = map.center;
      const foeDistC = Math.hypot(foePred.x - c.x, foePred.y - c.y);
      const nearEdge = foeDistC > map.radius - 5.0;
      const inX = foeDistC > 1e-3 ? (c.x - foePred.x) / foeDistC : 0;
      const inY = foeDistC > 1e-3 ? (c.y - foePred.y) / foeDistC : 0;

      let best = null;
      let bestScore = -1e9;
      for (let k = 0; k < 24; k++) {
        const ang = (k / 24) * Math.PI * 2;
        const ux = Math.cos(ang);
        const uy = Math.sin(ang);
        const nx = foePred.x + ux * needleDist;
        const ny = foePred.y + uy * needleDist;
        const rx = nx - ux * spawnOffset;
        const ry = ny - uy * spawnOffset;
        if (!insideBounds(nx, ny, NEEDLE_R + 0.05, map.bounds, 0.05)) continue;
        if (!insideBounds(rx, ry, rockR, map.bounds, 0.05)) continue;
        // 严禁在岩浆内生成攻击岩石（落入岩浆会立刻变成 bridge=true 石桥，无法撞击角色造成伤害！）
        if (Math.hypot(rx - c.x, ry - c.y) >= map.radius - 0.15) continue;
        if (Math.hypot(rx - selfPos.x, ry - selfPos.y) < rockR + selfPos.r + 0.16) continue;
        if (Math.hypot(rx - foePred.x, ry - foePred.y) < rockR + foePred.r + 0.18) continue;
        if (rocks.some(r => Math.hypot(rx - r.x, ry - r.y) < rockR + r.r + 0.12)) continue;
        if (rocks.some(r => Math.hypot(nx - r.x, ny - r.y) < NEEDLE_R + r.r + 0.12)) continue;

        const dMe = Math.hypot(nx - selfPos.x, ny - selfPos.y);
        // headOn > 0 表示敌方正朝岩石位置移动（迎面撞击极大省蓝！）
        const headOn = foePred.vx * ux + foePred.vy * uy;
        // lavaAlign > 0 表示岩石在圆心侧，撞击直接把对手轰出安全圈落入岩浆！
        const lavaAlign = nearEdge ? (inX * ux + inY * uy) * 14 : 0;
        const score = -dMe * 3.6 + headOn * 2.8 + lavaAlign;
        if (score > bestScore) {
          bestScore = score;
          best = { nx, ny, dx: -ux, dy: -uy, rockR };
        }
      }
      return best;
    }

    function analyzeIncomingOrb(orb, self, effEnergy = orb.energy) {
      const sp = Math.hypot(orb.vx, orb.vy);
      if (sp < 2) return null;
      const rx = self.x - orb.x;
      const ry = self.y - orb.y;
      const rvx = self.vx - orb.vx;
      const rvy = self.vy - orb.vy;
      const tcaOrb = (rx * orb.vx + ry * orb.vy) / (sp * sp);
      if (tcaOrb < -0.05 || tcaOrb > 1.5) return null;
      const cx = orb.x + orb.vx * Math.max(0, tcaOrb);
      const cy = orb.y + orb.vy * Math.max(0, tcaOrb);
      const miss = Math.hypot(self.x - cx, self.y - cy);
      const relSq = rvx * rvx + rvy * rvy;
      const tcaRel = relSq > 1e-4 ? clamp(-(rx * rvx + ry * rvy) / relSq, 0, 1.5) : 0;
      const relMiss = Math.hypot(rx + rvx * tcaRel, ry + rvy * tcaRel);
      const blastR = Math.sqrt(effEnergy / 5);
      return { sp, tcaOrb, miss, tcaRel, relMiss, blastR };
    }

    function getSafeTargetRadius(map, notice) {
      if (notice && notice.remaining <= 165) {
        return Math.max(2.5, notice.radius - 2.2);
      }
      if (urgentNoticeRadius !== null && map.radius > urgentNoticeRadius) {
        return Math.max(2.5, urgentNoticeRadius - 2.2);
      }
      return Math.max(2.5, map.radius - 2.0);
    }

    // 60Hz 免费智能走位：岩浆/缩圈优先 + 全程避火 + 弹道/飞岩急避 + 近中距低损耗压制
    function computeMoveDir(self, foe, rocks, allOrbs, myShares, flames, curCellFire, map, notice, tick, wantCloseSlam) {
      const c = map.center;
      const dCenter = Math.hypot(self.x - c.x, self.y - c.y);
      const safeR = getSafeTargetRadius(map, notice);
      const curSurf = map.at(self.x, self.y);

      let gx = 0;
      let gy = 0;

      // 0. 岩浆与缩圈安全回撤
      if (curSurf.kind === 'lava' || curSurf.deep || dCenter > map.radius - 1.2) {
        const len = dCenter || 1;
        gx += ((c.x - self.x) / len) * 65;
        gy += ((c.y - self.y) / len) * 65;
      } else if (dCenter > safeR) {
        const len = dCenter || 1;
        const urgency = (notice && notice.remaining < 85) ? 50 : 22;
        gx += ((c.x - self.x) / len) * (urgency + (dCenter - safeR) * 4);
        gy += ((c.y - self.y) / len) * (urgency + (dCenter - safeR) * 4);
      }

      // 1. 规避敌方能量球与贴脸信标
      for (let i = 0; i < allOrbs.length; i++) {
        const o = allOrbs[i];
        const isPureMine = myOrbs.has(o.id) && myShares[o.id] === undefined;
        if (isPureMine) continue;
        const enemyShare = myShares[o.id] !== undefined ? Math.max(0, o.energy - myShares[o.id]) : o.energy;
        if (enemyShare <= 0.05) continue;

        if (o.energy <= 0.25 && dist(self, o) < 3.5) {
          const dx = self.x - o.x;
          const dy = self.y - o.y;
          const d = Math.hypot(dx, dy) || 1;
          gx += (dx / d) * 35;
          gy += (dy / d) * 35;
          continue;
        }

        const blastR = Math.sqrt(enemyShare / 5);
        const sp = Math.hypot(o.vx, o.vy);
        if (sp < 2) {
          if (o.kind === 'fire') {
            const dx = self.x - o.x;
            const dy = self.y - o.y;
            const d = Math.hypot(dx, dy);
            const safeOrbR = blastR + 1.8;
            if (d < safeOrbR && d > 1e-3) {
              gx += (dx / d) * (safeOrbR - d) * 14;
              gy += (dy / d) * (safeOrbR - d) * 14;
            }
          }
          continue;
        }

        const info = analyzeIncomingOrb(o, self, enemyShare);
        if (!info) continue;
        const dangerR = o.kind === 'fire' ? info.blastR + 1.55 : info.blastR + 1.0;
        if (info.tcaOrb < 1.2 && info.miss < dangerR) {
          const ux = o.vx / info.sp;
          const uy = o.vy / info.sp;
          const p1x = -uy, p1y = ux;
          const p2x = uy, p2y = -ux;
          const scoreSide = (px, py) => {
            const nx = self.x + px * 3.0;
            const ny = self.y + py * 3.0;
            let s = 0;
            const nd = Math.hypot(nx - c.x, ny - c.y);
            if (nd > safeR) s -= (nd - safeR) * 14 + 25;
            else s += Math.min(safeR - nd, 5) * 2.5;
            for (let k = 0; k < rocks.length; k++) {
              const r = rocks[k];
              if (r.bridge) continue;
              if (Math.hypot(nx - r.x, ny - r.y) < r.r + self.r + 1.1) s -= 16;
            }
            const sameSide = (px * (self.x - o.x) + py * (self.y - o.y)) >= 0;
            if (sameSide && info.miss > 0.30) s += 14;
            return s;
          };
          const useP1 = scoreSide(p1x, p1y) >= scoreSide(p2x, p2y);
          const urgency = clamp(1.2 - info.tcaOrb, 0.35, 1.2) * (o.kind === 'fire' ? 32 : 14);
          gx += (useP1 ? p1x : p2x) * urgency;
          gy += (useP1 ? p1y : p2y) * urgency;
        }
      }

      // 2. 远离尚未消散的火海边缘（若身处火中优先顺势冲出外圈，避免掉头困在多层火心！）
      let flameFx = 0;
      let flameFy = 0;
      const curSp = Math.hypot(self.vx, self.vy);
      for (let i = 0; i < flames.length; i++) {
        const f = flames[i];
        const dx = self.x - f.x;
        const dy = self.y - f.y;
        const d = Math.hypot(dx, dy);
        const avoidR = f.r + 0.75;
        if (d < avoidR) {
          const isHot = (tick - f.start < 11);
          const w = (isHot ? 20 : 8) * (avoidR - d) * clamp(f.energy / 4, 0.5, 4);
          if (d < f.r && curSp >= 3.2) {
            const vux = self.vx / curSp;
            const vuy = self.vy / curSp;
            if (d < 0.35 || (dx * vux + dy * vuy) >= -0.25 * d) {
              flameFx += vux * w * 1.4;
              flameFy += vuy * w * 1.4;
              continue;
            }
          }
          if (d > 1e-3) {
            flameFx += (dx / d) * w;
            flameFy += (dy / d) * w;
          } else {
            flameFx += (c.x - self.x) * 2;
            flameFy += (c.y - self.y) * 2;
          }
        }
      }
      const flLen = Math.hypot(flameFx, flameFy);
      if (flLen > 1e-3) {
        const cap = curCellFire.layers > 0 ? 44 : 24;
        gx += (flameFx / flLen) * Math.min(cap, flLen);
        gy += (flameFy / flLen) * Math.min(cap, flLen);
      }

      // 3. 躲避陆地高速岩石
      for (let i = 0; i < rocks.length; i++) {
        const r = rocks[i];
        if (r.bridge) continue;
        const sp = Math.hypot(r.vx, r.vy);
        if (sp > 5) {
          const ux = r.vx / sp, uy = r.vy / sp;
          const rx = self.x - r.x, ry = self.y - r.y;
          const along = rx * ux + ry * uy;
          const cross = rx * uy - ry * ux;
          if (along > -0.5 && along < sp * 0.65 + r.r + self.r && Math.abs(cross) < r.r + self.r + 1.25) {
            const sign = cross >= 0 ? 1 : -1;
            gx += uy * sign * 36;
            gy += -ux * sign * 36;
          }
        }
      }

      // 4. 战术控距：破甲模式果断突进 4.3~6.8 格打低损耗瞬陨；常规压进 6.2~10.5 格压低星针损耗！
      const dx = foe.x - self.x;
      const dy = foe.y - self.y;
      const dFoe = Math.hypot(dx, dy) || 1;
      const ux = dx / dFoe;
      const uy = dy / dFoe;

      const idealMin = wantCloseSlam ? 4.1 : (map.radius <= 14 ? 5.0 : 6.2);
      const idealMax = wantCloseSlam ? 5.3 : (map.radius <= 14 ? 8.2 : 10.5);

      const phase = Math.floor(tick / 24);
      const strafeDir = ((phase % 2 === 0) ? 1 : -1) * (side === 0 ? 1 : -1);
      gx += -uy * strafeDir * (wantCloseSlam ? 3.8 : 5.8);
      gy += ux * strafeDir * (wantCloseSlam ? 3.8 : 5.8);

      if (dFoe > idealMax) {
        const pull = Math.min(16.0, (dFoe - idealMax) * 1.45 + (wantCloseSlam ? 9.0 : 4.2));
        gx += ux * pull;
        gy += uy * pull;
      } else if (dFoe < idealMin) {
        const push = Math.min(9.5, (idealMin - dFoe) * 1.3 + 2.8);
        gx -= ux * push;
        gy -= uy * push;
      }

      if (dCenter > 2.2) {
        const inPull = clamp((dCenter - 2.2) * 0.42, 0, 6.2);
        gx += ((c.x - self.x) / dCenter) * inPull;
        gy += ((c.y - self.y) / dCenter) * inPull;
      }

      // 静态陆地岩石平滑避障
      for (let i = 0; i < rocks.length; i++) {
        const r = rocks[i];
        if (r.bridge) continue;
        const rx = self.x - r.x;
        const ry = self.y - r.y;
        const rd = Math.hypot(rx, ry);
        const safeRockR = self.r + r.r + 1.15;
        if (rd < safeRockR && rd > 1e-4) {
          const rep = (safeRockR - rd) * 12;
          gx += (rx / rd) * rep;
          gy += (ry / rd) * rep;
        }
      }

      const len = Math.hypot(gx, gy);
      return len > 1e-4 ? { x: gx / len, y: gy / len } : { x: 0, y: 0 };
    }

    // 构造「折跃星针」多层装甲地火引爆回调（全 hz:0 一次性 onTimer，零僵尸回调；全部读取实时 liveMp，绝不余额不足！）
    function makeFlameNeedleOnTimer(planEnergy) {
      return function onNeedle({ tick, host, self, world, map }) {
        chargeBudget(tick, 1);
        const meObj = world[me];
        const foe = world[enemy];
        if (!self || !meObj || !foe) return null;
        syncLive(tick, meObj);

        if (dist(self, foe) > 1.75) return null;
        if (dist(self, meObj) < Math.sqrt(planEnergy / 5) + 0.1 && foe.hp > planEnergy * 0.9) return null;

        const lossMult = 1 + dist(meObj, self) / 20;
        const reserve = foe.hp <= planEnergy * 0.9 ? 0.5 : 3.0;
        const maxAffordE = Math.floor(Math.max(0, liveMp - reserve) / (2 * lossMult) - 0.05);
        const energy = Math.min(planEnergy, maxAffordE);
        if (energy < 6) return null;

        const cCreate = createCost(self, meObj, energy, 1);
        if (liveMp < cCreate) return null;

        const remBud = Math.max(0, BUDGET_LIMIT - budgetUsed - 2);
        if (remBud < 2) return null;

        // 对齐最强 10 层装甲配方（9×1.1 + 9.1），兼顾动态预算与能量缩放
        const wantLayers = energy >= 19 ? 9 : (energy >= 15 ? 7 : (energy >= 10 ? 5 : 3));
        const armorLayers = Math.min(wantLayers, Math.max(0, remBud - 2));
        const armorE = energy >= 19 ? 1.1 : (energy >= 14 ? 1.0 : 0.8);
        const coreE = Math.round((energy - armorLayers * armorE) * 10) / 10;

        const acts = [
          { type: 'create', source: me, kind: 'fire', energy, size: 1, hz: 0, as: '$bf', label: '多层星陨炎' }
        ];
        if (armorLayers > 0 && coreE >= 2.0) {
          for (let i = 0; i < armorLayers; i++) {
            acts.push({ type: 'release', target: '$bf', amount: armorE });
          }
          acts.push({ type: 'release', target: '$bf', amount: coreE });
        } else {
          acts.push({ type: 'release', target: '$bf', amount: energy });
        }
        chargeBudget(tick, acts.length);
        spendLiveMp(cCreate);
        flameAttacksSent++;
        lastFlameEnergy = energy;
        flameWindowDmg = 0;
        flameWindowUntil = tick + 12;
        myFlames.push({ x: self.x, y: self.y, r: Math.sqrt(Math.max(coreE, energy) / 5), start: tick, energy });
        return acts;
      };
    }

    // 构造「回星星针」中转段（hz:0 一次性 onTimer，在拐点生出第二段 hz:0 星针直扑敌方，彻底杜绝僵尸 60Hz 预算泄露！）
    function makeBounceRelayOnTimer(mode, payloadParam) {
      return function onRelay({ tick, self, world, map }) {
        chargeBudget(tick, 1);
        const meObj = world[me];
        const foe = world[enemy];
        if (!self || !meObj || !foe) return null;
        syncLive(tick, meObj);
        if (BUDGET_LIMIT - budgetUsed < 5) return null;

        const rocks = sameTickRocks.slice();
        for (const [, o] of Object.entries(world)) if (o.kind === 'rock') rocks.push(o);
        const foePred = {
          x: clamp(foe.x + foe.vx * DT, map.bounds.left + 1.2, map.bounds.right - 1.2),
          y: clamp(foe.y + foe.vy * DT, map.bounds.top + 1.2, map.bounds.bottom - 1.2),
          vx: foe.vx,
          vy: foe.vy,
          r: foe.r
        };

        let tx, ty, nextTimer, label;
        if (mode === 'rock') {
          const drop = findNeedleRockDropPos(foePred, payloadParam, meObj, rocks, map);
          if (!drop) return null;
          tx = drop.nx;
          ty = drop.ny;
          nextTimer = makeRockNeedleOnTimer(payloadParam);
          label = '折跃瞬陨针';
        } else {
          tx = foePred.x;
          ty = foePred.y;
          nextTimer = makeFlameNeedleOnTimer(payloadParam);
          label = '折跃星针';
        }
        if (findBlockingRock(self.x, self.y, tx, ty, NEEDLE_R, rocks, 0.06)) return null;

        const dx = tx - self.x;
        const dy = ty - self.y;
        const d = Math.hypot(dx, dy);
        if (d < 0.2) return null;
        const imp = Math.max(1, Math.round(d * 60 * NEEDLE_MASS));
        const cCreate = createCost(self, meObj, 1, 1);
        const cPush = pushCost(self, meObj, self, imp);
        if (liveMp < cCreate + cPush + 8) return null;

        chargeBudget(tick, 3);
        spendLiveMp(cCreate + cPush);
        return [
          { type: 'create', source: me, kind: 'ice', energy: 1, size: 1, hz: 0, after: 1, onTimer: nextTimer, as: '$n2', label },
          { type: 'release', target: '$n2', amount: 0.9 },
          { type: 'push', source: me, target: '$n2', direction: [dx, dy], impulse: imp }
        ];
      };
    }

    // 构造「折跃瞬陨」迎面/推浆零窗破甲岩击回调（仅在陆地内生岩，绝不误生岩浆石桥！）
    function makeRockNeedleOnTimer(rockE) {
      return function onRockNeedle({ tick, host, self, world, myShares, map }) {
        chargeBudget(tick, 1);
        const meObj = world[me];
        const foe = world[enemy];
        if (!self || !meObj || !foe) return null;
        syncLive(tick, meObj);
        if (BUDGET_LIMIT - budgetUsed < 3) return null;

        const aimX = foe.x + foe.vx * DT * 0.45;
        const aimY = foe.y + foe.vy * DT * 0.45;
        const dx = aimX - self.x;
        const dy = aimY - self.y;
        const dFoe = Math.hypot(dx, dy);
        if (dFoe < 1.3 || dFoe > 5.0) return null;
        const ux = dx / dFoe;
        const uy = dy / dFoe;

        const vFoeAway = Math.max(-2.5, foe.vx * ux + foe.vy * uy);
        const rocks = sameTickRocks.slice();
        for (const [, o] of Object.entries(world)) if (o.kind === 'rock') rocks.push(o);
        const myAmt = Math.floor(((myShares[host] ?? self.energy) + 1e-9) * 10) / 10;

        for (let tryE = rockE; tryE >= 3; tryE--) {
          const rR = 1.25 * Math.sqrt(tryE / 20);
          const sOff = self.radius + rR + 0.2;
          const rx = self.x + ux * sOff;
          const ry = self.y + uy * sOff;
          const gapNow = Math.hypot(foe.x - rx, foe.y - ry) - (foe.r + rR);
          if (gapNow < 0.025 || gapNow > 1.25) continue;
          if (!insideBounds(rx, ry, rR, map.bounds, 0.04)) continue;
          // 严禁在岩浆内生岩（落浆变石桥无法伤敌！）
          if (Math.hypot(rx - map.center.x, ry - map.center.y) >= map.radius - 0.15) continue;
          if (Math.hypot(rx - meObj.x, ry - meObj.y) < rR + meObj.r + 0.05) continue;
          let blocked = false;
          for (let i = 0; i < rocks.length; i++) {
            const o = rocks[i];
            if (Math.hypot(rx - o.x, ry - o.y) < rR + o.r + 0.04) { blocked = true; break; }
          }
          if (blocked) continue;

          const spForFullDmg = Math.max(11, Math.ceil(7 + tryE + vFoeAway + 1.5));
          const spForQuickHit = Math.ceil((gapNow + 0.12) * 38 + Math.max(0, vFoeAway));
          const needSp = Math.max(spForFullDmg, Math.min(21, spForQuickHit));
          const imp = Math.ceil(needSp * tryE);
          const cCreate = createCost(self, meObj, tryE, 1);
          const cPush = pushCost(self, meObj, { x: rx, y: ry }, imp);
          const totalC = cCreate + cPush;
          const reserve = foe.hp <= tryE ? 0 : 2.0;
          if (liveMp >= totalC + reserve) {
            const out = [
              { type: 'create', source: me, kind: 'rock', energy: tryE, dx: ux, dy: uy, hz: 0, as: '$sr', label: '折跃瞬陨' },
              { type: 'push', source: me, target: '$sr', direction: [ux, uy], impulse: imp }
            ];
            if (myAmt >= 0.1 && BUDGET_LIMIT - budgetUsed >= 4) {
              out.push({ type: 'release', target: host, amount: myAmt });
            }
            chargeBudget(tick, out.length);
            spendLiveMp(totalC);
            sameTickRocks.push({ x: rx, y: ry, r: rR });
            lastRockSlamHitTick = tick;
            return out;
          }
        }
        return null;
      };
    }

    function makeLavaShoveOnHit(center) {
      return function onHit({ tick, hit, host, self, world, myShares }) {
        chargeBudget(tick, 1);
        if (hit.target !== enemy) return null;
        const foe = world[enemy];
        const amt = myShares[host] ?? self.energy;
        if (amt <= 0.2 || !foe) return null;
        const outX = foe.x - center.x;
        const outY = foe.y - center.y;
        const outLen = Math.hypot(outX, outY);
        const dir = outLen > 1e-3 ? [outX / outLen, outY / outLen] : hit.direction;
        const imp = Math.floor(amt * 10);
        if (imp < 10 || BUDGET_LIMIT - budgetUsed < 2) return null;
        chargeBudget(tick, 1);
        return { type: 'push', source: host, target: enemy, direction: dir, impulse: imp };
      };
    }

    return {
      // 60Hz 满频感知：确保次帧 100% 零漏帧亚格灭火，配合按需移动节流稳定维持在 120 预算红线之下！
      hz: 60,
      onNotice({ tick, notice, self }) {
        chargeBudget(tick, 1);
        if (notice) urgentNoticeRadius = notice.radius;
        if (notice && self && Math.hypot(self.x - notice.center.x, self.y - notice.center.y) > notice.radius - 2.0) {
          const dx = notice.center.x - self.x;
          const dy = notice.center.y - self.y;
          const len = Math.hypot(dx, dy) || 1;
          lastMoveX = dx / len;
          lastMoveY = dy / len;
          lastMoveTick = tick;
          chargeBudget(tick, 1);
          return { type: 'move', x: lastMoveX, y: lastMoveY };
        }
        return null;
      },
      onTick({ tick, self, world, myShares, map, notice }) {
        advanceBudgetTo(tick);
        let usedNow = 1;
        // 为次帧星针 onTimer 预留 14 次预算（灭火紧急通道预留 2 次硬底线）
        const avail = () => BUDGET_LIMIT - budgetUsed - usedNow - 14;
        const hardAvail = () => BUDGET_LIMIT - budgetUsed - usedNow - 2;

        const foe = world[enemy];
        if (!self || !foe) {
          chargeBudget(tick, usedNow);
          return null;
        }
        syncLive(tick, self);

        if (lastFoeHp !== null && foe.hp < lastFoeHp - 0.05) {
          const dmg = lastFoeHp - foe.hp;
          lastFoeDmgTick = tick;
          if (tick <= flameWindowUntil) flameWindowDmg += dmg;
        }
        lastFoeHp = foe.hp;
        if (flameWindowUntil === tick && flameAttacksSent >= 1 && lastFlameEnergy >= 14 && flameWindowDmg < 5.0) {
          // 若满能多层地火在 12 帧窗口内只打了 <5.0 HP（无论靠多层灭火还是高速跑出），切入破甲瞬陨收益显著更高！
          enemyMultiExtinguish++;
        }

        if (urgentNoticeRadius !== null && map.radius <= urgentNoticeRadius) {
          urgentNoticeRadius = null;
        }
        while (myFrostZones.length && tick - myFrostZones[0].tick > 8) {
          myFrostZones.shift();
        }
        while (myFlames.length && tick - myFlames[0].start > 25) {
          myFlames.shift();
        }
        while (pendingOrbs.length && tick - pendingOrbs[0].bornTick > 4) {
          pendingOrbs.shift();
        }

        const rocks = [];
        const allOrbs = [];
        const flames = [];
        const frosts = [];
        const currentOrbIdSet = new Set();
        const newlyAppearedOrbs = [];

        // 按世界快照注册顺序同步所有新生地火/冰面到 Q=4 亚格镜像！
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
            if (!seenFieldIds.has(id)) {
              seenFieldIds.add(id);
              mirrorLayField('fire', obj.x, obj.y, obj.r, obj.start, obj.energy);
            }
          } else if (obj.kind === 'frost') {
            frosts.push({ id, ...obj });
            if (!seenFieldIds.has(id)) {
              seenFieldIds.add(id);
              mirrorLayField('ice', obj.x, obj.y, obj.r, obj.start, obj.energy);
            }
          }
        }

        // 精准侦测对手本帧是否释放多层冰灭火
        let newEnemyFrostsOnMyFlame = 0;
        for (let i = 0; i < frosts.length; i++) {
          const fr = frosts[i];
          if (fr.start === tick - 1) {
            const overlapsMyFlame = myFlames.some(mf =>
              tick - mf.start <= 8 && Math.hypot(fr.x - mf.x, fr.y - mf.y) < mf.r + fr.r
            );
            const isMyFrost = myFrostZones.some(p =>
              Math.abs(p.tick - fr.start) <= 1 && Math.hypot(p.x - fr.x, p.y - fr.y) < 0.35
            );
            if (overlapsMyFlame && !isMyFrost) newEnemyFrostsOnMyFlame++;
          }
        }
        if (newEnemyFrostsOnMyFlame >= 3) enemyMultiExtinguish++;
        else if (newEnemyFrostsOnMyFlame >= 1) enemySingleExtinguish++;

        for (let i = 0; i < newlyAppearedOrbs.length; i++) {
          const o = newlyAppearedOrbs[i];
          if (myShares[o.id] !== undefined) {
            if (myShares[o.id] > 0) {
              myOrbs.set(o.id, { kind: o.kind, role: 'attack', bornTick: tick, fused: true });
            }
            continue;
          }
          let bestIdx = -1;
          let bestErr = 2.0;
          for (let j = 0; j < pendingOrbs.length; j++) {
            const p = pendingOrbs[j];
            if (p.kind !== o.kind) continue;
            const dtSec = (tick - p.bornTick) * DT;
            const posErr = Math.hypot(o.x - (p.x + p.vx * dtSec), o.y - (p.y + p.vy * dtSec));
            if (posErr < bestErr) {
              bestErr = posErr;
              bestIdx = j;
            }
          }
          if (bestIdx >= 0) {
            const matched = pendingOrbs.splice(bestIdx, 1)[0];
            myOrbs.set(o.id, { kind: o.kind, role: matched.role, bornTick: matched.bornTick, fused: false });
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
          if (myOrbs.has(o.id)) myActiveOrbs.push({ ...o, meta: myOrbs.get(o.id) });
          else enemyOrbs.push(o);
        }

        const actions = [];
        let aliasSeq = 0;
        const nextAlias = (prefix) => '$' + prefix + (++aliasSeq);

        const addAct = (req, costMp = 0, urgent = false) => {
          const rem = urgent ? hardAvail() : avail();
          if (rem <= 0) return false;
          if (costMp > liveMp + 1e-9) return false;
          actions.push(req);
          usedNow++;
          if (costMp > 0) spendLiveMp(costMp);
          return true;
        };

        const bloodGain = (needMp, minKeepHp = 8) => {
          if (hardAvail() <= 0 || needMp <= 0 || liveHp <= minKeepHp + 2) return false;
          const room = Math.floor(self.maxMP - liveMp);
          const want = Math.min(room, Math.ceil(needMp));
          const maxSpend = Math.floor(liveHp - minKeepHp);
          const gain = Math.min(want, Math.floor(maxSpend / 2));
          if (gain <= 0) return false;
          const spend = gain * 2;
          actions.push({ type: 'exchange', from: 'hp', amount: spend });
          usedNow++;
          liveHp -= spend;
          liveMp = Math.min(self.maxMP, Math.round((liveMp + gain) * 10) / 10);
          return true;
        };

        // 预先评估战术模式与本帧移动方向，精确预演本帧末尾将踩入的 0.25×0.25 小格！
        const foeSurf = map.at(foe.x, foe.y);
        const foeDistCenter = Math.hypot(foe.x - map.center.x, foe.y - map.center.y);
        const foeOnLavaIce = foeSurf.kind === 'ice' && foeDistCenter > map.radius;
        const quietLong = tick - lastFoeDmgTick >= 180;
        const foeUsesMultiExt = enemyMultiExtinguish >= 1;
        const wantCloseSlam = (foeUsesMultiExt || quietLong) && !foeOnLavaIce;

        const curCx = Math.floor(self.x * Q);
        const curCy = Math.floor(self.y * Q);
        const curCellFire = queryCellFire(curCx, curCy, tick);
        let desiredMove = computeMoveDir(self, foe, rocks, allOrbs, myShares, flames, curCellFire, map, notice, tick, wantCloseSlam);

        // 2 MP 亚格避火微停：若当前 0.25×0.25 小格已彻底清火，但外围仍有 >=3 层高热火海（且无飞岩/岩浆危机），
        // 优先稳住当前安全小格撑过剩余 ~0.12 秒爆发期，省下 6~10 MP 与 22 预算！
        const curSurf = map.at(self.x, self.y);
        const safeRNow = getSafeTargetRadius(map, notice);
        const dCenterNow = Math.hypot(self.x - map.center.x, self.y - map.center.y);
        let holdInSafeCell = false;
        if (curCellFire.layers === 0 && curSurf.kind !== 'lava' && dCenterNow <= safeRNow) {
          const probe = predictNextPos(self, desiredMove, curCellFire.hasIce, map.bounds);
          const pCx = Math.floor(probe.x * Q);
          const pCy = Math.floor(probe.y * Q);
          if (pCx !== curCx || pCy !== curCy) {
            const probeFire = queryCellFire(pCx, pCy, tick);
            const dangerRock = rocks.some(rk => !rk.bridge && Math.hypot(rk.vx, rk.vy) > 10 && dist(self, rk) < 7);
            if (probeFire.layers >= 3 && probeFire.maxRemHot >= 2 && !dangerRock) {
              const cxMid = (curCx + 0.5) / Q;
              const cyMid = (curCy + 0.5) / Q;
              const hx = (cxMid - self.x) * 30 - self.vx;
              const hy = (cyMid - self.y) * 30 - self.vy;
              const hl = Math.hypot(hx, hy);
              desiredMove = hl > 0.2 ? { x: hx / hl, y: hy / hl } : { x: 0, y: 0 };
              holdInSafeCell = true;
            }
          }
        }

        const dotMove = desiredMove.x * lastMoveX + desiredMove.y * lastMoveY;
        const urgentMove = holdInSafeCell || curSurf.kind === 'lava' || curCellFire.layers > 0 ||
          enemyOrbs.some(o => (o.energy <= 0.25 && dist(self, o) < 4) || (analyzeIncomingOrb(o, self)?.tcaOrb < 0.6));
        const moveInterval = holdInSafeCell ? 1 : (urgentMove ? 2 : 6);
        const willSendMove = hardAvail() >= 1 && ((tick === 0) || (dotMove < 0.90 && tick - lastMoveTick >= moveInterval) || (tick - lastMoveTick >= 18));
        const activeMove = willSendMove ? desiredMove : { x: lastMoveX, y: lastMoveY };
        const nextPos = predictNextPos(self, activeMove, curCellFire.hasIce, map.bounds);
        const nextCx = Math.floor(nextPos.x * Q);
        const nextCy = Math.floor(nextPos.y * Q);

        // ============================================================
        // 优先级 1：踏浆瞬救！（落入岩浆当帧凝冰垫脚 + 向心反推回台！）
        // ============================================================
        const nextSurf = map.at(nextPos.x, nextPos.y);
        if ((curSurf.kind === 'lava' || nextSurf.kind === 'lava') && tick - lastLavaSaveTick >= 2) {
          const saveE = 2;
          const saveCost = createCost(self, self, saveE);
          if (liveMp < saveCost && liveHp > 10) bloodGain(saveCost - liveMp, 5);
          if (liveMp >= saveCost && hardAvail() >= 2) {
            const al = nextAlias('sav');
            if (addAct({ type: 'create', source: me, kind: 'ice', energy: saveE, size: 1, hz: 0, as: al, label: '踏浆凝冰' }, saveCost, true)) {
              addAct({ type: 'release', target: al, amount: saveE }, 0, true);
              myFrostZones.push({ x: self.x, y: self.y, tick });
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
            if (liveMp >= pCost) {
              addAct({ type: 'push', source: me, target: me, direction: [-outX, -outY], impulse: imp }, pCost, true);
            }
          }
        }

        // ============================================================
        // 优先级 2：60Hz 亚格精准瞬霜湮灭！（仅对本帧末尾实际落点小格的真实残余火层出手，零遗漏、零重复！）
        // ============================================================
        const nextCellFire = queryCellFire(nextCx, nextCy, tick);
        const needExt = nextCellFire.layers > 0 && (
          nextCellFire.dmgNow >= 0.42 ||
          (nextCellFire.layers === 1 && nextCellFire.dmgNow >= 0.25 && nextCellFire.maxRemHot >= 1)
        );
        if (needExt && hardAvail() >= 2) {
          const maxClearable = Math.min(nextCellFire.layers, Math.max(1, hardAvail() - 1));
          const sameCell = (nextCx === curCx && nextCy === curCy);
          let minPerLayer = 0.1;
          if (!sameCell) {
            const dCell = Math.hypot((nextCx + 0.5) / Q - self.x, (nextCy + 0.5) / Q - self.y);
            minPerLayer = Math.max(0.1, Math.ceil((5 * dCell * dCell + 1e-5) * 10) / 10);
          }
          // 1 层用 1.0（半径 0.45 一次横扫 8 格！仅 2 MP）；2 层用 0.5（仍仅 2 MP！）；3+ 层用精确最小半径（同格 0.1 仅 2 MP 团灭 10 层！）
          let perLayer = minPerLayer;
          if (maxClearable === 1) perLayer = Math.max(minPerLayer, 1.0);
          else if (maxClearable === 2) perLayer = Math.max(minPerLayer, 0.5);

          const iceE = Math.max(1, Math.ceil(maxClearable * perLayer - 1e-9));
          const iceCost = createCost(self, self, iceE);
          if (liveMp < iceCost && nextCellFire.dmgNow >= 1.2 && liveHp > 14) {
            bloodGain(iceCost - liveMp, 8);
          }
          if (liveMp >= iceCost) {
            const al = nextAlias('ext');
            if (addAct({ type: 'create', source: me, kind: 'ice', energy: iceE, size: 1, hz: 0, as: al, label: '瞬霜湮灭' }, iceCost, true)) {
              let leftAmt = Math.round(iceE * 10);
              const stepTenths = Math.max(1, Math.round(perLayer * 10));
              for (let k = 0; k < maxClearable && leftAmt > 0 && hardAvail() >= 1; k++) {
                const isLast = (k === maxClearable - 1);
                const useTenths = isLast ? leftAmt : Math.min(leftAmt, stepTenths);
                if (addAct({ type: 'release', target: al, amount: useTenths / 10 }, 0, true)) {
                  leftAmt -= useTenths;
                }
              }
              myFrostZones.push({ x: self.x, y: self.y, tick });
            }
          }
        }

        // ============================================================
        // 优先级 3：反制敌方高速飞岩（2 MP「折光石盾」）& 弹飞敌方中转信标
        // ============================================================
        if (tick - lastShieldTick >= 8 && liveMp >= 2.0 && hardAvail() >= 1) {
          for (let i = 0; i < rocks.length; i++) {
            const r = rocks[i];
            if (r.bridge || counteredRocks.has(r.id)) continue;
            const sp = Math.hypot(r.vx, r.vy);
            if (sp < 12) continue;
            const rx = self.x - r.x;
            const ry = self.y - r.y;
            const tca = (rx * r.vx + ry * r.vy) / (sp * sp);
            if (tca > 0.01 && tca < 0.35) {
              const miss = Math.hypot(self.x - (r.x + r.vx * tca), self.y - (r.y + r.vy * tca));
              if (miss < self.r + r.r + 0.35) {
                const ux = (r.x - self.x) / (Math.hypot(rx, ry) || 1);
                const uy = (r.y - self.y) / (Math.hypot(rx, ry) || 1);
                const shR = 1.25 * Math.sqrt(1 / 20);
                const sx = self.x + (self.r + shR + 0.2) * ux;
                const sy = self.y + (self.r + shR + 0.2) * uy;
                const valid = insideBounds(sx, sy, shR, map.bounds, 0.04) &&
                  Math.hypot(sx - foe.x, sy - foe.y) >= shR + foe.r + 0.06 &&
                  !rocks.some(rk => Math.hypot(sx - rk.x, sy - rk.y) < shR + rk.r + 0.05);
                if (valid && addAct({ type: 'create', source: me, kind: 'rock', energy: 1, dx: ux, dy: uy, hz: 0, label: '折光石盾' }, 2.0, true)) {
                  counteredRocks.add(r.id);
                  sameTickRocks.push({ x: sx, y: sy, r: shR });
                  lastShieldTick = tick;
                  break;
                }
              }
            }
          }
        }

        if (liveMp >= 4.0 && avail() >= 1) {
          for (let i = 0; i < enemyOrbs.length; i++) {
            const eo = enemyOrbs[i];
            if (eo.energy > 0.25 || yeetedNeedles.has(eo.id)) continue;
            const dMe = dist(self, eo);
            if (dMe > 24 || dMe < 1.5) continue;
            const imp = 4;
            const pCost = pushCost(self, self, eo, imp);
            if (liveMp >= pCost + 4.0) {
              if (addAct({ type: 'push', source: me, target: eo.id, direction: [eo.x - self.x, eo.y - self.y], impulse: imp }, pCost, true)) {
                yeetedNeedles.add(eo.id);
                break;
              }
            }
          }
        }

        // ============================================================
        // 优先级 4：引爆场上残留的我方直飞火球
        // ============================================================
        for (let i = 0; i < myActiveOrbs.length; i++) {
          const o = myActiveOrbs[i];
          if (o.kind !== 'fire' || o.meta.role === 'shove') continue;
          const amt = Math.floor(((myShares[o.id] ?? o.energy) + 1e-9) * 10) / 10;
          if (amt < 0.1) continue;
          const dSelf = dist(o, self);
          const rFull = Math.sqrt(amt / 5);
          if (dSelf < rFull + 0.05 && foe.hp > amt * 0.9) continue;

          const dNow = dist(o, foe);
          const dNext = Math.hypot(o.x + o.vx * DT - (foe.x + foe.vx * DT), o.y + o.vy * DT - (foe.y + foe.vy * DT));
          if ((dNow <= 0.75 || (dNow < rFull - 0.10 && dNext >= dNow - 0.02) || (foeOnLavaIce && dNow < rFull + 0.05)) && hardAvail() >= 1) {
            if (addAct({ type: 'release', target: o.id, amount: amt }, 0, true)) {
              myFlames.push({ x: o.x, y: o.y, r: rFull, start: tick, energy: amt });
            }
          }
        }

        // ============================================================
        // 优先级 5：瞬发偏转弹反（对常规高能敌火球低耗侧推）
        // ============================================================
        if (tick - lastDeflectTick >= 14 && liveMp >= 14 && avail() >= 1) {
          for (let i = 0; i < enemyOrbs.length; i++) {
            const o = enemyOrbs[i];
            if (o.kind !== 'fire' || o.energy < 10 || deflectedIds.has(o.id)) continue;
            const info = analyzeIncomingOrb(o, self);
            if (!info) continue;
            if (info.tcaOrb >= 0.08 && info.tcaOrb <= 0.38 && info.miss < info.blastR + 0.25 && info.relMiss < info.blastR + 0.12 && dist(self, o) <= 18) {
              const ux = o.vx / info.sp;
              const uy = o.vy / info.sp;
              const cross = (self.x - o.x) * uy - (self.y - o.y) * ux;
              const dirX = cross >= 0 ? -uy : uy;
              const dirY = cross >= 0 ? ux : -ux;
              const needDv = Math.min(13, (info.blastR + 1.2 - info.miss) / Math.max(0.10, info.tcaOrb) + 2.5);
              const imp = clamp(Math.ceil(needDv * o.mass), 10, 38);
              const pCost = pushCost(self, self, o, imp);
              if (pCost <= liveMp && pCost <= 14) {
                if (addAct({ type: 'push', source: me, target: o.id, direction: [dirX, dirY], impulse: imp }, pCost, true)) {
                  deflectedIds.add(o.id);
                  lastDeflectTick = tick;
                  break;
                }
              }
            }
          }
        }

        // ============================================================
        // 优先级 6：清除贴脸残血挡路小石
        // ============================================================
        const dMeFoe = dist(self, foe);
        if (liveMp >= 65 && tick - lastRockClearTick >= 30 && avail() >= 2) {
          const blockingTinyRock = rocks.find(rk =>
            !rk.bridge && rk.hp <= 4.0 && dist(self, rk) < 6.0 &&
            findBlockingRock(self.x, self.y, foe.x, foe.y, 0.8, [rk], 0.15)
          );
          if (blockingTinyRock) {
            const imp = Math.max(10, Math.ceil(blockingTinyRock.mass * 14));
            const pCost = pushCost(self, self, blockingTinyRock, imp);
            if (pCost <= 10 && liveMp >= pCost + 10) {
              if (addAct({ type: 'push', source: me, target: blockingTinyRock.id, direction: [foe.x - blockingTinyRock.x, foe.y - blockingTinyRock.y], impulse: imp }, pCost)) {
                lastRockClearTick = tick;
              }
            }
          }
        }

        // ============================================================
        // 优先级 7：精准熔心逐浪推（仅当敌方已在岩浆内，或贴边且低蓝/踩冰/即将缩圈时出手，绝不白烧 30 MP 推满蓝满血对手！）
        // ============================================================
        const foeOnIce = frosts.some(fr => dist(foe, fr) <= fr.r + 0.1);
        const collapseTrap = notice && notice.remaining <= 20 && foeDistCenter >= notice.radius - 1.5;
        const foeAlreadyInLava = foeDistCenter > map.radius + 0.35;
        const foeEdgeVulnerable = foeDistCenter >= map.radius - (foeOnIce ? 2.2 : 1.0) && (foe.mp < 16 || foeOnIce || collapseTrap);
        const foeKillableByLava = foeAlreadyInLava || foeEdgeVulnerable || collapseTrap;

        if (foeKillableByLava && tick - lastShoveTick >= 45 && avail() >= 2) {
          const outLen = foeDistCenter || 1;
          const outX = (foe.x - map.center.x) / outLen;
          const outY = (foe.y - map.center.y) / outLen;
          if (dMeFoe <= 10.5 && liveMp >= 36) {
            const imp = 100;
            const pCost = pushCost(self, self, foe, imp);
            if (liveMp >= pCost + 4 && addAct({ type: 'push', source: me, target: enemy, direction: [outX, outY], impulse: imp }, pCost)) {
              lastShoveTick = tick;
            }
          } else if (liveMp >= 42 && dMeFoe <= 26) {
            const eShove = 6;
            const mShove = eShove / 5;
            const spShove = 58;
            const impShove = Math.ceil(spShove * mShove);
            const cC = createCost(self, self, eShove);
            const cP = pushCost(self, self, self, impShove);
            if (liveMp >= cC + cP + 4 && !findBlockingRock(self.x, self.y, foe.x, foe.y, 0.55, rocks, 0.14)) {
              const al = nextAlias('shv');
              if (addAct({
                type: 'create', source: me, kind: 'fire', energy: eShove, size: 1, hz: 0, as: al, label: '熔心逐浪弹',
                onHit: makeLavaShoveOnHit(map.center)
              }, cC)) {
                addAct({ type: 'push', source: me, target: al, direction: [foe.x - self.x, foe.y - self.y], impulse: impShove }, cP);
                pendingOrbs.push({ kind: 'fire', role: 'shove', x: self.x, y: self.y, vx: 0, vy: 0, bornTick: tick });
                lastShoveTick = tick;
              }
            }
          }
        }

        // ============================================================
        // 优先级 8：核心主攻 —— 多层灭火手切换【迎面/推浆折跃瞬陨 & 贴脸瞬陨】破甲，常规猛砸【19E 十层星陨炎】！
        // ============================================================
        const needleCooldown = foeOnLavaIce ? 14 : (wantCloseSlam ? 18 : (dMeFoe <= 13 ? 22 : 28));
        const needleRangeGood = dMeFoe <= 20 || (tick >= 120 && liveMp >= 84) || foeOnLavaIce;

        if (needleRangeGood && tick - lastNeedleTick >= needleCooldown && avail() >= 3) {
          let attacked = false;

          // 8A-1. 贴脸零损耗同帧「贴脸瞬陨」（4.0~5.4 格，0 传输损耗、0 信标成本、0 折光窗口！）
          if (wantCloseSlam && dMeFoe >= 3.9 && dMeFoe <= 5.4) {
            const rockE = foe.hp <= 8 ? clamp(Math.ceil(foe.hp), 4, 8) : 6;
            const rockR = 1.25 * Math.sqrt(rockE / 20);
            const spawnD = self.r + rockR + 0.2;
            const gap = dMeFoe - spawnD - (foe.r + rockR);
            if (gap >= 0.06 && gap <= 0.68) {
              const ux = (foe.x - self.x) / dMeFoe;
              const uy = (foe.y - self.y) / dMeFoe;
              const rx = self.x + spawnD * ux;
              const ry = self.y + spawnD * uy;
              const allRocksNow = rocks.concat(sameTickRocks);
              const valid = insideBounds(rx, ry, rockR, map.bounds, 0.04) &&
                Math.hypot(rx - map.center.x, ry - map.center.y) < map.radius - 0.15 &&
                !allRocksNow.some(rk => Math.hypot(rx - rk.x, ry - rk.y) < rockR + rk.r + 0.06);
              if (valid) {
                const vFoeAway = Math.max(-2.5, foe.vx * ux + foe.vy * uy);
                const spFull = Math.max(11, Math.ceil(7 + rockE + vFoeAway + 1.5));
                const spQuick = Math.ceil((gap + 0.12) * 38 + Math.max(0, vFoeAway));
                const needSp = Math.max(spFull, Math.min(21, spQuick));
                const imp = Math.ceil(needSp * rockE);
                const cC = createCost(self, self, rockE);
                const cP = pushCost(self, self, { x: rx, y: ry }, imp);
                const totalC = cC + cP;
                if (foe.hp <= rockE && liveMp < totalC && totalC - liveMp <= 6 && liveHp >= 45) {
                  bloodGain(totalC - liveMp, 25);
                }
                if (liveMp >= totalC + (foe.hp <= rockE ? 0 : 4.0)) {
                  const al = nextAlias('ps');
                  if (addAct({ type: 'create', source: me, kind: 'rock', energy: rockE, dx: ux, dy: uy, hz: 0, as: al, label: '贴脸瞬陨' }, cC)) {
                    addAct({ type: 'push', source: me, target: al, direction: [ux, uy], impulse: imp }, cP);
                    sameTickRocks.push({ x: rx, y: ry, r: rockR });
                    lastNeedleTick = tick;
                    attacked = true;
                  }
                }
              }
            }
          }

          const foePred1 = {
            x: clamp(foe.x + foe.vx * DT, map.bounds.left + 1.2, map.bounds.right - 1.2),
            y: clamp(foe.y + foe.vy * DT, map.bounds.top + 1.2, map.bounds.bottom - 1.2),
            vx: foe.vx,
            vy: foe.vy,
            r: foe.r
          };

          // 8A-2. 迎面/推浆「折跃瞬陨」（距离 <= 16 格，按迎面低速推击仅耗 32~50 MP 稳定打 5~6 点破甲真伤！）
          if (!attacked && wantCloseSlam && dMeFoe <= 16) {
            const rockE = foe.hp <= 7 ? clamp(Math.ceil(foe.hp), 4, 7) : (dMeFoe <= 9 ? 6 : 5);
            const drop = findNeedleRockDropPos(foePred1, rockE, self, rocks.concat(sameTickRocks), map);
            if (drop) {
              const dest = { x: drop.nx, y: drop.ny };
              const route = planNeedleRoute(self, dest, rocks, enemyOrbs, map.bounds);
              if (route) {
                const firstPt = route.direct ? route.target : route.waypoint;
                const d1 = Math.hypot(firstPt.x - self.x, firstPt.y - self.y);
                const imp1 = Math.max(1, Math.round(d1 * 60 * NEEDLE_MASS));
                const cLaunch = createCost(self, self, 1) + pushCost(self, self, self, imp1);
                const vFoeAway = Math.max(-2.5, foe.vx * drop.dx + foe.vy * drop.dy);
                const estSp = clamp(Math.ceil(7 + rockE + vFoeAway + 2), 11, 20);
                const estPayload = createCost(dest, self, rockE) + pushCost(dest, self, dest, Math.ceil(estSp * rockE)) + (route.direct ? 0 : 7.0);
                const needTotal = cLaunch + estPayload + (foe.hp <= rockE ? 1.0 : 4.0);
                if (liveMp >= needTotal) {
                  const al = nextAlias('rnd');
                  const dir1 = [firstPt.x - self.x, firstPt.y - self.y];
                  if (Math.hypot(dir1[0], dir1[1]) > 1e-4 && addAct({
                    type: 'create',
                    source: me,
                    kind: 'ice',
                    energy: 1,
                    size: 1,
                    hz: 0,
                    after: 1,
                    onTimer: route.direct ? makeRockNeedleOnTimer(rockE) : makeBounceRelayOnTimer('rock', rockE),
                    as: al,
                    label: route.direct ? '折跃瞬陨针' : '回星瞬陨针'
                  }, createCost(self, self, 1))) {
                    addAct({ type: 'release', target: al, amount: 0.9 }, 0);
                    addAct({ type: 'push', source: me, target: al, direction: dir1, impulse: imp1 }, pushCost(self, self, self, imp1));
                    lastNeedleTick = tick;
                    attacked = true;
                  }
                }
              }
            }
          }

          // 8B. 「折跃星针 + 多层星陨炎」（若破甲瞬陨久未打出则立刻放行地火兜底，彻底杜绝僵局！）
          const slamStalled = tick - lastFoeDmgTick >= 240;
          const holdMpForSlam = wantCloseSlam && !slamStalled && dMeFoe <= 15 && liveMp < 86;
          if (!attacked && !holdMpForSlam) {
            const route = planNeedleRoute(self, foePred1, rocks, enemyOrbs, map.bounds);
            if (route) {
              const firstPt = route.direct ? route.target : route.waypoint;
              const d1 = Math.hypot(firstPt.x - self.x, firstPt.y - self.y);
              const imp1 = Math.max(1, Math.round(d1 * 60 * NEEDLE_MASS));
              const cLaunch = createCost(self, self, 1) + pushCost(self, self, self, imp1);

              const lossMult = 1 + dMeFoe / 20;
              let wantE = foeOnLavaIce ? 6 : (dMeFoe <= 15 ? 19 : (dMeFoe <= 21 ? 15 : 12));
              if (foe.hp <= 14) wantE = Math.min(wantE, Math.max(7, Math.ceil(foe.hp * 0.9)));
              const estFireCost = Math.ceil(wantE * 10 * lossMult * 2) / 10 + (route.direct ? 0 : 7.0);
              const minFireCost = Math.ceil(8 * 10 * lossMult * 2) / 10 + (route.direct ? 0 : 7.0);

              if (liveMp >= cLaunch + minFireCost + 4.0 && (liveMp >= cLaunch + estFireCost + 4.0 || liveMp >= 78)) {
                const al = nextAlias('fnd');
                const dir1 = [firstPt.x - self.x, firstPt.y - self.y];
                if (Math.hypot(dir1[0], dir1[1]) > 1e-4 && addAct({
                  type: 'create',
                  source: me,
                  kind: 'ice',
                  energy: 1,
                  size: 1,
                  hz: 0,
                  after: 1,
                  onTimer: route.direct ? makeFlameNeedleOnTimer(wantE) : makeBounceRelayOnTimer('flame', wantE),
                  as: al,
                  label: route.direct ? '折跃星针' : '回星星针'
                }, createCost(self, self, 1))) {
                  addAct({ type: 'release', target: al, amount: 0.9 }, 0);
                  addAct({ type: 'push', source: me, target: al, direction: dir1, impulse: imp1 }, pushCost(self, self, self, imp1));
                  lastNeedleTick = tick;
                  attacked = true;
                }
              }
            }
          }
        }

        // ============================================================
        // 优先级 9：远距超高速直飞补充火力（防止开局拉近距离时满蓝溢出）
        // ============================================================
        if (dMeFoe > 22 && liveMp >= 82 && tick - lastDirectShotTick >= 35 && tick - lastNeedleTick >= 15 && avail() >= 2) {
          const energy = 10;
          const mass = energy / 5;
          const sp = 58;
          const imp = Math.ceil(sp * mass);
          const cC = createCost(self, self, energy);
          const cP = pushCost(self, self, self, imp);
          const tF = Math.min(0.8, dMeFoe / sp) * 0.85;
          const tx = clamp(foe.x + foe.vx * tF, map.bounds.left + 1.5, map.bounds.right - 1.5);
          const ty = clamp(foe.y + foe.vy * tF, map.bounds.top + 1.5, map.bounds.bottom - 1.5);
          if (liveMp >= cC + cP + 6.0 && !findBlockingRock(self.x, self.y, tx, ty, 0.72, rocks, 0.14)) {
            const al = nextAlias('df');
            const dir = [tx - self.x, ty - self.y];
            const dl = Math.hypot(dir[0], dir[1]) || 1;
            if (addAct({ type: 'create', source: me, kind: 'fire', energy, size: 1, hz: 0, as: al, label: '星陨极速炎' }, cC)) {
              addAct({ type: 'push', source: me, target: al, direction: dir, impulse: imp }, cP);
              pendingOrbs.push({ kind: 'fire', role: 'attack', x: self.x, y: self.y, vx: (dir[0] / dl) * sp, vy: (dir[1] / dl) * sp, bornTick: tick });
              lastDirectShotTick = tick;
            }
          }
        }

        // ============================================================
        // 优先级 10：按需更新免费移动向量（60Hz 节流，严格控制预算峰值）
        // ============================================================
        if (willSendMove && hardAvail() >= 1) {
          if (addAct({ type: 'move', x: desiredMove.x, y: desiredMove.y }, 0, urgentMove)) {
            lastMoveX = desiredMove.x;
            lastMoveY = desiredMove.y;
            lastMoveTick = tick;
          }
        }

        chargeBudget(tick, usedNow);
        return actions.length ? actions : null;
      }
    };
  }
};
