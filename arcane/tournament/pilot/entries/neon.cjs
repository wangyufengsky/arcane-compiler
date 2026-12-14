// 角色名：折跃星陨 (92 HP / 90 MP)
// 原创技能：
// 1. 微岩折跃炮：就地生成 1 质量微岩，贴身零传输损耗加速后瞬时折跃至敌侧当帧瞬杀；
//    未命中时沿场心方向保留高速，次帧仅耗约 0.5 MP 持续折跃追杀，并附带友伤射线避让与规律闪避预判双杀。
// 2. 相序反制与缴械：利用 6 帧结算先后手轮换，后手帧接管场上高速微岩反杀或导入边界消速（先校验全额反制可行性再省闪现）；
//    先手帧识别劫持型对手以节省无谓拉锯耗蓝，并采用多角度确定性抗齐射折跃闪避。
// 3. 破障烈焰与血蓝熔炉：若敌方重岩彻底封死近身落点则切换折跃烈焰穿石灼烧，
//    并结合溢出回血与绝境燃血换蓝保证续航、生存与残局胜率。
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
    const SAFE_SPEED = 7;
    const ROCK1_R = 1.25 * Math.sqrt(1 / 20); // ~0.2795085
    const BUDGET_LIMIT = 120;

    // 滚动 60 帧预算精确追踪
    const budgetRing = new Array(60).fill(0);
    let budgetUsed = 0;

    // 战局记忆
    let lastMoveX = 0;
    let lastMoveY = 0;
    let lastMoveTick = -100;
    let createdRockTick = -100;
    let createdFireTick = -100;
    let lastFoePos = null;
    let foeDodgeCount = 0;
    let lastDodgeVec = null;
    let prevDodgeVec = null;

    // 侦测对手是否会在其后手帧劫持我们的高速微岩
    let sentFirstMoverRock = null; // { id, tick }
    let foeHijackCount = 0;

    function dist(a, b) {
      return Math.hypot(a.x - b.x, a.y - b.y);
    }

    function inside(x, y, r, margin = 0.03) {
      const m = r + margin;
      return x >= BOUNDS.left + m && x <= BOUNDS.right - m &&
             y >= BOUNDS.top + m && y <= BOUNDS.bottom - m;
    }

    function obstructed(x, y, r, solidBodies, ignoreId, margin = 0.03) {
      for (let i = 0; i < solidBodies.length; i++) {
        const o = solidBodies[i];
        if (o.id === ignoreId) continue;
        if (Math.hypot(x - o.x, y - o.y) < r + o.r + margin) return true;
      }
      return false;
    }

    // 点 P 到线段 AB 的最短距离（用于友伤射线检测）
    function pointToSegmentDist(px, py, ax, ay, bx, by) {
      const dx = bx - ax;
      const dy = by - ay;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1e-12) return Math.hypot(px - ax, py - ay);
      let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    }

    // 检查岩石从 (px, py) 以速度 (vx, vy) 飞出未来 2.5 帧是否可能误伤己方
    function risksFriendlyFire(px, py, vx, vy, rockR, selfPos) {
      const endX = px + vx * DT * 2.5;
      const endY = py + vy * DT * 2.5;
      const d = pointToSegmentDist(selfPos.x, selfPos.y, px, py, endX, endY);
      return d < selfPos.r + rockR + 0.45;
    }

    function pushFee(caster, source, target, impulse) {
      const local = Math.ceil(impulse * (20 + dist(caster, target)) / 20);
      const loss = Math.ceil(local * dist(source, caster) / 20);
      return (local + loss) / 10;
    }

    function teleportFee(caster, source, target, toX, toY) {
      const d = Math.hypot(target.x - toX, target.y - toY);
      const local = Math.ceil(target.mass * d);
      const loss = Math.ceil(local * dist(source, caster) / 20);
      return (local + loss) / 10;
    }

    function detHash(tick, a, b, salt) {
      let h = (tick * 2654435761) ^ (Math.round(a * 17) * 374761393) ^
              (Math.round(b * 23) * 668265263) ^ (salt * 1274126177);
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }

    // 寻找岩石在施法者身边的合法生成方向
    function findRockCreateDir(selfPos, foe, solidBodies, tick) {
      const baseAngle = Math.atan2(foe.y - selfPos.y, foe.x - selfPos.x);
      const d = selfPos.r + ROCK1_R + 0.2;
      for (let k = 0; k < 24; k++) {
        const sign = (k % 2 === 0 ? 1 : -1);
        const step = Math.ceil(k / 2);
        const ang = baseAngle + sign * step * (Math.PI / 12) + (tick % 3) * 0.02;
        const dx = Math.cos(ang);
        const dy = Math.sin(ang);
        const px = selfPos.x + d * dx;
        const py = selfPos.y + d * dy;
        if (inside(px, py, ROCK1_R, 0.04) && !obstructed(px, py, ROCK1_R, solidBodies, null, 0.04)) {
          return { dx, dy };
        }
      }
      return null;
    }

    // 为已有高速岩石（速度方向固定为 u）寻找命中 targetPt 的折跃落点（带友伤检查）
    function findFastRockStrikePos(rock, targetPt, targetR, selfPos, solidBodies, preferWallKill) {
      const speed = Math.hypot(rock.vx, rock.vy);
      if (speed < 12) return null;
      const ux = rock.vx / speed;
      const uy = rock.vy / speed;
      const rSum = targetR + rock.r;
      const maxGap = Math.max(0.12, (speed - 12) * DT - 0.12);
      const maxDist = Math.min(rSum + maxGap, rSum + 1.8);

      const distSteps = [rSum + 0.14, rSum + 0.28, rSum + 0.5, Math.min(maxDist, rSum + 0.85)];
      const latSteps = [0, 0.25, -0.25, 0.5, -0.5, 0.75, -0.75];

      let best = null;
      let bestScore = -1e9;
      for (const off of distSteps) {
        if (off > maxDist) continue;
        for (const lat of latSteps) {
          const px = targetPt.x - ux * off - uy * lat;
          const py = targetPt.y - uy * off + ux * lat;
          const dToTarget = Math.hypot(px - targetPt.x, py - targetPt.y);
          if (dToTarget < rSum + 0.06) continue;
          if (!inside(px, py, rock.r, 0.03)) continue;
          if (obstructed(px, py, rock.r, solidBodies, rock.id, 0.03)) continue;
          // 严禁射穿目标误伤自己！
          if (risksFriendlyFire(px, py, rock.vx, rock.vy, rock.r, selfPos)) continue;

          const rx = targetPt.x - px;
          const ry = targetPt.y - py;
          const proj = rx * ux + ry * uy;
          const perp = Math.abs(rx * uy - ry * ux);
          if (proj <= 0 || perp >= rSum * 0.85) continue;
          const cosHit = Math.sqrt(Math.max(0, 1 - (perp / rSum) ** 2));
          let score = cosHit * 100 - Math.abs(lat) * 20 - (dToTarget - rSum) * 15;
          const afterX = px + ux * speed * DT;
          const afterY = py + uy * speed * DT;
          const hitsWall = !inside(afterX, afterY, rock.r, 0.05);
          if (preferWallKill && hitsWall) score += 8;
          if (!preferWallKill && !hitsWall) score += 8;
          if (score > bestScore) {
            bestScore = score;
            best = { x: px, y: py, cosHit };
          }
        }
      }
      return best;
    }

    // 为准备加速的岩石选择最佳折跃点与方向（无友伤、当帧必中、miss 后向场心开阔区飞出保速）
    function findFreshRockStrikePlan(rock, foe, selfPos, solidBodies, targetSpeed, preferWallKill) {
      const rSum = foe.r + rock.r;
      const radii = [rSum + 0.14, rSum + 0.35, rSum + 0.75];
      let best = null;
      let bestScore = -1e9;

      for (const rad of radii) {
        for (let k = 0; k < 24; k++) {
          const ang = (k / 24) * Math.PI * 2;
          const px = foe.x + Math.cos(ang) * rad;
          const py = foe.y + Math.sin(ang) * rad;
          if (!inside(px, py, rock.r, 0.03)) continue;
          if (obstructed(px, py, rock.r, solidBodies, rock.id, 0.03)) continue;

          const ux = -Math.cos(ang);
          const uy = -Math.sin(ang);
          if (risksFriendlyFire(px, py, ux * targetSpeed, uy * targetSpeed, rock.r, selfPos)) continue;

          const tx = ux > 1e-4 ? (BOUNDS.right - rock.r - px) / ux
                   : ux < -1e-4 ? (BOUNDS.left + rock.r - px) / ux : 100;
          const ty = uy > 1e-4 ? (BOUNDS.bottom - rock.r - py) / uy
                   : uy < -1e-4 ? (BOUNDS.top + rock.r - py) / uy : 100;
          const wallDist = Math.min(tx, ty);

          const headOn = -(foe.vx * ux + foe.vy * uy);
          let score = headOn * 2.5 - (rad - rSum) * 30;
          if (preferWallKill) {
            score += (wallDist < 3.5 ? 25 : -wallDist * 0.5);
          } else {
            score += Math.min(wallDist, 25) * 1.5;
          }
          const toCenterX = CENTER.x - foe.x;
          const toCenterY = CENTER.y - foe.y;
          const cNorm = Math.hypot(toCenterX, toCenterY) || 1;
          score += ((ux * toCenterX + uy * toCenterY) / cNorm) * 6;

          if (score > bestScore) {
            bestScore = score;
            best = { x: px, y: py, ux, uy, rad };
          }
        }
        if (best) break;
      }
      return best;
    }

    // 寻找把敌方高速岩石导入墙面/墙角消速的折跃落点（1 帧内将所有高速分量清零，且不误伤自己）
    function findWallDisarmPos(rock, selfPos, solidBodies) {
      const speed = Math.hypot(rock.vx, rock.vy);
      if (speed < 10) return null;
      const fastX = Math.abs(rock.vx) > 14;
      const fastY = Math.abs(rock.vy) > 14;
      const stepX = Math.max(0.08, Math.min(0.45, Math.abs(rock.vx) * DT * 0.55));
      const stepY = Math.max(0.08, Math.min(0.45, Math.abs(rock.vy) * DT * 0.55));
      const candidates = [];

      if (fastX && fastY) {
        // 双轴均高速时，必须送入对应墙角，1 帧内同时清零 vx 和 vy！
        const cx = rock.vx > 0 ? BOUNDS.right - rock.r - stepX : BOUNDS.left + rock.r + stepX;
        const cy = rock.vy > 0 ? BOUNDS.bottom - rock.r - stepY : BOUNDS.top + rock.r + stepY;
        candidates.push({ x: cx, y: cy, mode: 'corner' });
      } else if (fastX) {
        const wx = rock.vx > 0 ? BOUNDS.right - rock.r - stepX : BOUNDS.left + rock.r + stepX;
        const wy = Math.max(BOUNDS.top + rock.r + 0.2, Math.min(BOUNDS.bottom - rock.r - 0.2, rock.y));
        candidates.push({ x: wx, y: wy, mode: 'vertical' });
      } else if (fastY) {
        const wx = Math.max(BOUNDS.left + rock.r + 0.2, Math.min(BOUNDS.right - rock.r - 0.2, rock.x));
        const wy = rock.vy > 0 ? BOUNDS.bottom - rock.r - stepY : BOUNDS.top + rock.r + stepY;
        candidates.push({ x: wx, y: wy, mode: 'horizontal' });
      }

      let best = null;
      let bestCost = Infinity;
      for (const c of candidates) {
        const shifts = c.mode === 'corner' ? [0] : [0, 2.5, -2.5, 5.5, -5.5, 9, -9];
        for (const shift of shifts) {
          const px = c.mode === 'horizontal' ? c.x + shift : c.x;
          const py = c.mode === 'vertical' ? c.y + shift : c.y;
          if (!inside(px, py, rock.r, 0.03)) continue;
          if (obstructed(px, py, rock.r, solidBodies, rock.id, 0.03)) continue;
          if (risksFriendlyFire(px, py, rock.vx, rock.vy, rock.r, selfPos)) continue;
          const d = Math.hypot(px - rock.x, py - rock.y);
          if (d < bestCost) {
            bestCost = d;
            best = { x: px, y: py };
          }
        }
      }
      return best;
    }

    // 多角度抗齐射确定性折跃闪避（避免固定 ±90° 被多岩预判齐射狙击）
    function findSafeDodgePos(self, foe, solidBodies, fastRocks, flames, tick, multiThreat) {
      const axisAngle = Math.atan2(foe.y - self.y, foe.x - self.x);
      const h1 = detHash(tick, self.x, foe.y, 11 + side * 7);
      const h2 = detHash(tick, foe.x, self.y, 23 + side * 13);
      const h3 = detHash(tick, self.x + foe.x, self.y + foe.y, 37);

      // 多岩齐射威胁时拉大跳跃距离并刻意避开 ±90° (最常见的预判点)
      const minDist = multiThreat ? 4.5 : 3.3;
      const maxDist = multiThreat ? 5.7 : 4.4;
      const targetDist = minDist + h2 * (maxDist - minDist);

      // 挑选难以预判的斜向/斜后向目标偏角（覆盖 ±38°~±68° 和 ±112°~±152°）
      const sectorTable = multiThreat
        ? [0.72, -0.72, 2.22, -2.22, 1.12, -1.12, 2.55, -2.55]
        : [0.85, -0.85, 2.15, -2.15, 1.25, -1.25, 1.92, -1.92, 0.65, -0.65, 2.45, -2.45];
      const chosenOffset = sectorTable[Math.floor(h1 * sectorTable.length) % sectorTable.length] + (h3 - 0.5) * 0.22;
      const preferredAngle = axisAngle + chosenOffset;

      let best = null;
      let bestScore = -1e9;

      const distOptions = [targetDist, minDist + 0.3, maxDist, 3.2];
      for (const rad of distOptions) {
        for (let k = 0; k < 24; k++) {
          const ang = preferredAngle + (k / 24) * Math.PI * 2;
          const px = self.x + Math.cos(ang) * rad;
          const py = self.y + Math.sin(ang) * rad;
          if (!inside(px, py, self.r, 0.05)) continue;
          if (obstructed(px, py, self.r, solidBodies, me, 0.05)) continue;

          // 检查地火风险
          let flameRisk = 0;
          for (let i = 0; i < flames.length; i++) {
            const f = flames[i];
            const fd = Math.hypot(px - f.x, py - f.y);
            if (fd < f.r + 0.35) {
              flameRisk += f.energy * (tick - f.start < 16 ? 3 : 1);
            }
          }

          // 检查高速岩石射线
          let rayPenalty = 0;
          for (let i = 0; i < fastRocks.length; i++) {
            const r = fastRocks[i];
            const sp = Math.hypot(r.vx, r.vy);
            if (sp < 10) continue;
            const ux = r.vx / sp;
            const uy = r.vy / sp;
            const perpOld = Math.abs((px - self.x) * uy - (py - self.y) * ux);
            if (perpOld < self.r + r.r + 0.4) rayPenalty += 90;
            const dx = px - r.x;
            const dy = py - r.y;
            const along = dx * ux + dy * uy;
            const perpNow = Math.abs(dx * uy - dy * ux);
            if (along > -1 && along < sp * DT * 4 + 2 && perpNow < self.r + r.r + 0.45) {
              rayPenalty += 140;
            }
          }

          // 与敌我连线的夹角：避免正对/正背（防远程直射狙击），多岩威胁时也避开正 ±90°（防上下 ±3.8 齐射陷阱）
          let relAng = ang - axisAngle;
          while (relAng > Math.PI) relAng -= Math.PI * 2;
          while (relAng < -Math.PI) relAng += Math.PI * 2;
          const absRel = Math.abs(relAng);
          let trapPenalty = 0;
          if (absRel < 0.32 || absRel > Math.PI - 0.32) trapPenalty += 40;
          if (multiThreat && Math.abs(absRel - Math.PI / 2) < 0.28 && rad < 4.9) trapPenalty += 55;

          // 偏好贴近本帧随机选中的 preferredAngle，保证不可预测性
          let dAng = ang - preferredAngle;
          while (dAng > Math.PI) dAng -= Math.PI * 2;
          while (dAng < -Math.PI) dAng += Math.PI * 2;
          const prefBonus = Math.cos(dAng) * 26;

          const wallMargin = Math.min(px - BOUNDS.left, BOUNDS.right - px, py - BOUNDS.top, BOUNDS.bottom - py);
          const score = prefBonus + Math.min(wallMargin, 5) * 2.5 - rad * 3.5 - flameRisk * 10 - rayPenalty - trapPenalty;
          if (score > bestScore) {
            bestScore = score;
            best = { x: px, y: py };
          }
        }
        if (best && bestScore > -15) break;
      }
      return best;
    }

    // 常规走位：逃离地火、躲避飞来的火球与近身岩石、保持机动空间
    function computeMoveDir(selfPos, foe, rocks, orbs, flames, tick) {
      let gx = 0;
      let gy = 0;

      for (let i = 0; i < flames.length; i++) {
        const f = flames[i];
        const dx = selfPos.x - f.x;
        const dy = selfPos.y - f.y;
        const d = Math.hypot(dx, dy);
        if (d < f.r + 0.9) {
          const w = (tick - f.start < 18 ? 16 : 8) * (f.r + 1.0 - d);
          if (d > 1e-4) {
            gx += (dx / d) * w;
            gy += (dy / d) * w;
          } else {
            gx += (CENTER.x - selfPos.x) * 0.5;
            gy += (CENTER.y - selfPos.y) * 0.5;
          }
        }
      }

      for (let i = 0; i < orbs.length; i++) {
        const o = orbs[i];
        const sp = Math.hypot(o.vx, o.vy);
        if (sp < 2) continue;
        const rx = selfPos.x - o.x;
        const ry = selfPos.y - o.y;
        const ux = o.vx / sp;
        const uy = o.vy / sp;
        const along = rx * ux + ry * uy;
        const dangerR = o.kind === 'fire' ? Math.sqrt(o.energy / 5) + 1.4 : 2.2;
        if (along > -1 && along < sp * 0.8 + dangerR) {
          const cross = rx * uy - ry * ux;
          if (Math.abs(cross) < dangerR + 1.0) {
            const sign = cross >= 0 ? 1 : -1;
            gx += uy * sign * 8;
            gy += -ux * sign * 8;
          }
        }
      }

      for (let i = 0; i < rocks.length; i++) {
        const r = rocks[i];
        const dx = selfPos.x - r.x;
        const dy = selfPos.y - r.y;
        const d = Math.hypot(dx, dy);
        const safe = selfPos.r + r.r + 1.6;
        if (d < safe && d > 1e-4) {
          const push = (safe - d) * 6;
          gx += (dx / d) * push;
          gy += (dy / d) * push;
        }
      }

      if (Math.hypot(gx, gy) < 1.5) {
        const dx = foe.x - selfPos.x;
        const dy = foe.y - selfPos.y;
        const d = Math.hypot(dx, dy) || 1;
        const ux = dx / d;
        const uy = dy / d;
        const strafeSign = (Math.floor(tick / 45) % 2 === 0 ? 1 : -1) * (side === 0 ? 1 : -1);
        gx += -uy * strafeSign * 2.5;
        gy += ux * strafeSign * 2.5;
        if (d < 14) {
          gx -= ux * 2.0;
          gy -= uy * 2.0;
        } else if (d > 30) {
          gx += ux * 1.5;
          gy += uy * 1.5;
        }
        if (selfPos.x < BOUNDS.left + 4) gx += 3;
        if (selfPos.x > BOUNDS.right - 4) gx -= 3;
        if (selfPos.y < BOUNDS.top + 3.5) gy += 3;
        if (selfPos.y > BOUNDS.bottom - 3.5) gy -= 3;
      }

      const len = Math.hypot(gx, gy);
      return len > 1e-4 ? { x: gx / len, y: gy / len } : { x: 0, y: 0 };
    }

    return {
      hz: 60,
      decide({ tick, self, world, myShares }) {
        const slot = tick % 60;
        budgetUsed -= budgetRing[slot];
        budgetRing[slot] = 0;

        let usedNow = 1;
        const avail = () => BUDGET_LIMIT - budgetUsed - usedNow;
        const safeAvail = () => avail() - 2;

        const foe = world[enemy];
        if (!self || !foe) {
          budgetRing[slot] = usedNow;
          budgetUsed += usedNow;
          return null;
        }

        // 侦测对手是否刚进行了折跃闪避及闪避向量是否固定
        if (lastFoePos) {
          const jump = Math.hypot(foe.x - lastFoePos.x, foe.y - lastFoePos.y);
          if (jump > 1.2) {
            foeDodgeCount++;
            prevDodgeVec = lastDodgeVec;
            lastDodgeVec = { x: foe.x - lastFoePos.x, y: foe.y - lastFoePos.y };
          }
        }
        lastFoePos = { x: foe.x, y: foe.y };

        // 侦测对手上帧是否劫持了我们在先手帧射过去的高速微岩
        if (sentFirstMoverRock && tick === sentFirstMoverRock.tick + 1) {
          const rk = world[sentFirstMoverRock.id];
          if (rk && dist(rk, self) < dist(rk, foe)) {
            foeHijackCount++;
          }
          sentFirstMoverRock = null;
        }

        // 解析场面实体
        const rocks = [];
        const orbs = [];
        const flames = [];
        const solidBodies = [
          { id: me, x: self.x, y: self.y, r: self.r },
          { id: enemy, x: foe.x, y: foe.y, r: foe.r }
        ];

        for (const [id, obj] of Object.entries(world)) {
          if (obj.kind === 'rock') {
            const item = { id, ...obj };
            rocks.push(item);
            solidBodies.push(item);
          } else if (obj.kind === 'fire' || obj.kind === 'ice') {
            orbs.push({ id, ...obj });
          } else if (obj.kind === 'flame') {
            flames.push({ id, ...obj });
          }
        }

        const swap = Math.floor(tick / 6) % 2;
        const weSettleFirst = (side === swap);
        const weSettleSecond = !weSettleFirst;
        const isLastSecondTick = weSettleSecond && (tick % 6 === 5);

        const actions = [];
        let simMP = self.mp;
        let simHP = self.hp;

        const pushAction = (req, cost = 0) => {
          if (avail() <= 0) return false;
          if (cost > simMP + 1e-9) return false;
          actions.push(req);
          usedNow++;
          simMP = Math.max(0, Math.round((simMP - cost) * 10) / 10);
          return true;
        };

        const canBloodGain = (needMp) => {
          const room = Math.floor(self.maxMP - simMP);
          const maxSpend = Math.floor(simHP - 1);
          return Math.min(room, Math.floor(maxSpend / 2)) >= Math.ceil(needMp);
        };

        const doExchangeHpToMp = (needMp) => {
          if (avail() <= 0 || needMp <= 0) return false;
          const room = Math.floor(self.maxMP - simMP);
          const wantGain = Math.min(room, Math.ceil(needMp));
          const maxSpend = Math.floor(simHP - 1);
          const spend = Math.min(maxSpend, wantGain * 2);
          const gain = Math.floor(spend / 2);
          if (gain <= 0) return false;
          const exactSpend = gain * 2;
          actions.push({ type: 'exchange', from: 'hp', amount: exactSpend });
          usedNow++;
          simHP -= exactSpend;
          simMP += gain;
          return true;
        };

        // 对手本帧含燃血换蓝在内的最大可用魔力上限（防止被低蓝对手燃血反杀偷袭！）
        const foeEffectiveMp = Math.min(foe.maxMP, foe.mp + Math.floor(Math.max(0, foe.hp - 1) / 2));

        // 满额一击必杀所需速度（含敌方最大逃逸速度 12 + 安全速 7 + 衰减/角度缓冲 9）
        const killSpeed = Math.max(40, Math.ceil(foe.hp + SAFE_SPEED + 12 + 9));
        // 实战中已飞行微岩仍可一击必杀的最低速度
        const liveKillSpeed = Math.max(32, Math.ceil(foe.hp + SAFE_SPEED + 10));

        const fastRocks = [];
        const smallReadyNearMe = [];
        const enemySmallThreats = [];
        let directHitThreat = false;

        for (let i = 0; i < rocks.length; i++) {
          const r = rocks[i];
          const sp = Math.hypot(r.vx, r.vy);
          const dMe = dist(self, r);
          const dFoe = dist(foe, r);

          if (sp >= 18) {
            fastRocks.push({ ...r, speed: sp });
            const rx = self.x - r.x;
            const ry = self.y - r.y;
            const along = (rx * r.vx + ry * r.vy) / sp;
            const perp = Math.abs(rx * r.vy - ry * r.vx) / sp;
            if (along > -0.2 && along < sp * DT * 2.5 + self.r + r.r && perp < self.r + r.r + 0.35) {
              directHitThreat = true;
            }
          }

          if (r.mass <= 2 && sp < 18 && dMe < 8) {
            smallReadyNearMe.push({ ...r, speed: sp, dMe });
          }

          if (r.mass <= 8 && sp < 18) {
            const minNeedImp = Math.ceil(22 * r.mass);
            const foePushEst = pushFee(foe, foe, r, minNeedImp);
            const foeTpEst = teleportFee(foe, foe, r, self.x, self.y);
            if (dFoe < 14 && foeEffectiveMp >= foePushEst + foeTpEst - 1) {
              enemySmallThreats.push(r);
            }
          }
        }

        fastRocks.sort((a, b) => {
          const aKill = a.speed >= liveKillSpeed ? 1 : 0;
          const bKill = b.speed >= liveKillSpeed ? 1 : 0;
          if (aKill !== bKill) return bKill - aKill;
          return (a.mass * dist(a, foe)) - (b.mass * dist(b, foe));
        });
        smallReadyNearMe.sort((a, b) => a.mass - b.mass || a.dMe - b.dMe);

        // ============================================================
        // 阶段 1：评估脚下地火、后手全额反制可行性与自保闪避
        // ============================================================
        let inHotFlame = false;
        let flameHotDmgEst = 0;
        for (let i = 0; i < flames.length; i++) {
          const f = flames[i];
          if (dist(self, f) <= f.r + 0.15) {
            const remHot = Math.max(0, 15 - (tick - f.start));
            flameHotDmgEst += remHot > 0
              ? f.energy * (remHot / 30)
              : f.energy * (Math.min(10, f.end - tick) / 210);
          }
        }
        if (flameHotDmgEst >= 6) inHotFlame = true;

        const hijackableFastRocks = fastRocks.filter(r => {
          const foeTpCost = teleportFee(foe, foe, r, self.x, self.y);
          return r.mass <= 10 && foeEffectiveMp >= foeTpCost - 0.5;
        });

        // 预先校验：后手结算时能否确定性地将场上所有可被劫持的高速岩全部反制（打敌或撞墙）？
        let selfPosNow = { x: self.x, y: self.y, r: self.r };
        let verifiedCounterPlan = null;

        if (weSettleSecond && !inHotFlame && enemySmallThreats.length === 0 && hijackableFastRocks.length > 0) {
          let totalCost = 0;
          let ok = true;
          const planItems = [];
          const hasFixedDodgePattern = foeDodgeCount >= 2 && lastDodgeVec && prevDodgeVec &&
            Math.hypot(lastDodgeVec.x - prevDodgeVec.x, lastDodgeVec.y - prevDodgeVec.y) < 1.0;

          for (let i = 0; i < hijackableFastRocks.length; i++) {
            const r = hijackableFastRocks[i];
            let dest = null;
            if (i === 0 && r.mass <= 4 && r.speed >= 35) {
              dest = findFastRockStrikePos(r, foe, foe.r, selfPosNow, solidBodies, isLastSecondTick);
            } else if (i === 1 && hasFixedDodgePattern && !isLastSecondTick && r.mass <= 4 && r.speed >= 35) {
              const predPt = { x: foe.x + lastDodgeVec.x, y: foe.y + lastDodgeVec.y };
              if (inside(predPt.x, predPt.y, foe.r, 0.05)) {
                dest = findFastRockStrikePos(r, predPt, foe.r, selfPosNow, solidBodies, false);
              }
            }
            if (!dest) {
              dest = findWallDisarmPos(r, selfPosNow, solidBodies);
            }
            if (!dest) {
              ok = false;
              break;
            }
            const c = teleportFee(selfPosNow, selfPosNow, r, dest.x, dest.y);
            totalCost = Math.round((totalCost + c) * 10) / 10;
            planItems.push({ rock: r, dest, cost: c, isStrike: i === 0 });
          }

          const needBlood = totalCost > simMP + 1e-9;
          const needBudget = planItems.length + (needBlood ? 1 : 0);
          if (ok && avail() >= needBudget && (!needBlood || (simHP > 4 && canBloodGain(totalCost - simMP)))) {
            verifiedCounterPlan = { items: planItems, totalCost };
          }
        }

        const hasRealEnemyRockThreat = enemySmallThreats.length > 0;
        const needDodge = inHotFlame ||
                          hasRealEnemyRockThreat ||
                          (weSettleFirst && hijackableFastRocks.length > 0) ||
                          (directHitThreat && !verifiedCounterPlan) ||
                          (weSettleSecond && hijackableFastRocks.length > 0 && !verifiedCounterPlan);

        if (needDodge && avail() >= 1) {
          const multiThreat = enemySmallThreats.length >= 2;
          const dodgePos = findSafeDodgePos(self, foe, solidBodies, fastRocks, flames, tick, multiThreat);
          if (dodgePos) {
            const dCost = teleportFee(self, self, self, dodgePos.x, dodgePos.y);
            if (simMP < dCost && simHP > 4 && avail() >= 2) {
              doExchangeHpToMp(dCost - simMP);
            }
            if (simMP >= dCost && pushAction({ type: 'teleport', source: me, target: me, x: dodgePos.x, y: dodgePos.y }, dCost)) {
              selfPosNow = { x: dodgePos.x, y: dodgePos.y, r: self.r };
              solidBodies[0] = { id: me, x: dodgePos.x, y: dodgePos.y, r: self.r };
              // 位置变化后作废旧坐标下的反制计划，进入阶段 2 重算
              verifiedCounterPlan = null;
            }
          }
        }

        // ============================================================
        // 阶段 2：主力进攻 & 后手缴械反制
        // ============================================================
        const handledRockIds = new Set();
        let firedStrikeThisTick = false;

        // 2A. 若已校验后手全额反制方案，直接精准执行（一发斩敌 + 其余缴械/预判双杀）
        if (verifiedCounterPlan) {
          if (simMP < verifiedCounterPlan.totalCost && simHP > 4) {
            doExchangeHpToMp(verifiedCounterPlan.totalCost - simMP);
          }
          for (const item of verifiedCounterPlan.items) {
            if (pushAction({ type: 'teleport', source: me, target: item.rock.id, x: item.dest.x, y: item.dest.y }, item.cost)) {
              handledRockIds.add(item.rock.id);
              if (item.isStrike) firedStrikeThisTick = true;
            }
          }
        }

        // 2B. 否则复用场上已有的高速轻岩打敌（先手帧遇到惯犯劫持者且对方蓝量充足时，省下无谓远距拉锯费）
        if (!firedStrikeThisTick) {
          for (let i = 0; i < fastRocks.length; i++) {
            const r = fastRocks[i];
            if (handledRockIds.has(r.id)) continue;
            if (r.mass > 4 || r.speed < Math.min(liveKillSpeed, 38)) continue;
            const strike = findFastRockStrikePos(r, foe, foe.r, selfPosNow, solidBodies, isLastSecondTick);
            if (!strike) continue;
            const tpCost = teleportFee(selfPosNow, selfPosNow, r, strike.x, strike.y);
            // 若我们先手结算且对手已多次劫持我们的远距微岩，且对手蓝量远超反劫持费 -> 跳过无意义的高价远距拉锯
            if (weSettleFirst && foeHijackCount >= 1 && tpCost > 1.8 && foeEffectiveMp >= tpCost + 3.5) {
              continue;
            }
            if (simMP < tpCost && r.speed >= liveKillSpeed && simHP > 6 && avail() >= 2 && weSettleSecond) {
              doExchangeHpToMp(tpCost - simMP);
            }
            if (simMP >= tpCost && safeAvail() >= 1) {
              if (pushAction({ type: 'teleport', source: me, target: r.id, x: strike.x, y: strike.y }, tpCost)) {
                handledRockIds.add(r.id);
                firedStrikeThisTick = true;
                if (weSettleFirst) sentFirstMoverRock = { id: r.id, tick };
                break;
              }
            }
          }
        }

        // 2C. 若尚未开火且身边有待发微岩 -> 贴身零损加速 + 瞬时折跃！
        let strikeBlockedByCage = false;
        if (!firedStrikeThisTick && smallReadyNearMe.length > 0 && avail() >= 2) {
          const r = smallReadyNearMe[0];
          const plan = findFreshRockStrikePlan(r, foe, selfPosNow, solidBodies, killSpeed, isLastSecondTick);
          if (plan) {
            const tpCost = teleportFee(selfPosNow, selfPosNow, r, plan.x, plan.y);
            let dvx = plan.ux * killSpeed - r.vx;
            let dvy = plan.uy * killSpeed - r.vy;
            let imp = Math.max(1, Math.ceil(Math.hypot(dvx, dvy) * r.mass));
            let pCost = pushFee(selfPosNow, selfPosNow, r, imp);

            if (simMP < pCost + tpCost && (pCost + tpCost - simMP) <= 10 && simHP > 24 && avail() >= 3) {
              doExchangeHpToMp(pCost + tpCost - simMP);
            }

            if (simMP < pCost + tpCost && simMP > tpCost + 5) {
              const distMult = (20 + dist(selfPosNow, r)) / 20;
              const maxImp = Math.floor(((simMP - tpCost) * 10 - 1) / distMult);
              if (maxImp >= Math.ceil(36 * r.mass)) {
                imp = maxImp;
                dvx = plan.ux * (imp / r.mass) - r.vx;
                dvy = plan.uy * (imp / r.mass) - r.vy;
                pCost = pushFee(selfPosNow, selfPosNow, r, imp);
              }
            }

            if (simMP >= pCost + tpCost && Math.hypot(dvx, dvy) > 1e-4) {
              if (pushAction({ type: 'push', source: me, target: r.id, direction: [dvx, dvy], impulse: imp }, pCost)) {
                pushAction({ type: 'teleport', source: me, target: r.id, x: plan.x, y: plan.y }, tpCost);
                handledRockIds.add(r.id);
                firedStrikeThisTick = true;
                if (weSettleFirst) sentFirstMoverRock = { id: r.id, tick };
              }
            }
          } else {
            strikeBlockedByCage = true;
            // 若敌方被小岩围死，先移走一块挡路小岩破洞
            const blockingSmall = rocks.find(rk => rk.mass <= 5 && dist(rk, foe) < 3.0);
            if (blockingSmall && avail() >= 1) {
              const clearX = CENTER.x;
              const clearY = CENTER.y;
              if (inside(clearX, clearY, blockingSmall.r, 0.1) && !obstructed(clearX, clearY, blockingSmall.r, solidBodies, blockingSmall.id, 0.1)) {
                const cCost = teleportFee(selfPosNow, selfPosNow, blockingSmall, clearX, clearY);
                if (simMP >= cCost) {
                  pushAction({ type: 'teleport', source: me, target: blockingSmall.id, x: clearX, y: clearY }, cCost);
                }
              }
            }
          }
        }

        // 2D. 后手结算帧：缴械剩余可被劫持的高速岩
        if (weSettleSecond && hijackableFastRocks.length > 0) {
          for (let i = 0; i < hijackableFastRocks.length; i++) {
            const r = hijackableFastRocks[i];
            if (handledRockIds.has(r.id)) continue;
            if (avail() <= 1) break;
            const wallPos = findWallDisarmPos(r, selfPosNow, solidBodies);
            if (wallPos) {
              const wCost = teleportFee(selfPosNow, selfPosNow, r, wallPos.x, wallPos.y);
              if (simMP >= wCost) {
                pushAction({ type: 'teleport', source: me, target: r.id, x: wallPos.x, y: wallPos.y }, wCost);
                handledRockIds.add(r.id);
              }
            }
          }
        }

        // 2E. 破障烈焰备选：若敌方用重石彻底封死落点，使用 25 能量折跃烈焰穿石灼烧
        const myFireOrb = orbs.find(o => o.kind === 'fire' && dist(o, selfPosNow) < 2.0 && o.energy >= 20);
        if (myFireOrb && avail() >= 2) {
          const flameR = Math.sqrt(myFireOrb.energy / 5);
          // 找一个离敌方 < flameR - 0.1 且不被阻挡的落点
          let bestFirePos = null;
          for (const rad of [foe.r + myFireOrb.radius + 0.1, flameR - 0.2]) {
            if (rad >= flameR - 0.05) continue;
            for (let k = 0; k < 24; k++) {
              const ang = (k / 24) * Math.PI * 2;
              const px = foe.x + Math.cos(ang) * rad;
              const py = foe.y + Math.sin(ang) * rad;
              if (inside(px, py, myFireOrb.radius, 0.03) && !obstructed(px, py, myFireOrb.radius, solidBodies, null, 0.03)) {
                bestFirePos = { x: px, y: py };
                break;
              }
            }
            if (bestFirePos) break;
          }
          if (bestFirePos) {
            const relAmt = myShares[myFireOrb.id] ?? myFireOrb.energy;
            const fCost = teleportFee(selfPosNow, selfPosNow, myFireOrb, bestFirePos.x, bestFirePos.y);
            if (relAmt > 0 && simMP >= fCost && pushAction({ type: 'teleport', source: me, target: myFireOrb.id, x: bestFirePos.x, y: bestFirePos.y }, fCost)) {
              pushAction({ type: 'release', target: myFireOrb.id, amount: relAmt }, 0);
              firedStrikeThisTick = true;
            }
          }
        } else if (strikeBlockedByCage && !firedStrikeThisTick && tick - createdFireTick >= 10 && simMP >= 35 && avail() >= 2) {
          if (pushAction({ type: 'create', source: me, kind: 'fire', energy: 25, size: 1, hz: 0, label: '破障赤焰' }, 25)) {
            createdFireTick = tick;
          }
        }

        // 2F. 若无可用待发微岩与高速微岩 -> 锻造 1 质量微岩供下帧击发
        const hasAnyUsableFastRock = fastRocks.some(r => r.mass <= 2 && r.speed >= 38);
        if (!firedStrikeThisTick && !strikeBlockedByCage && smallReadyNearMe.length === 0 && !hasAnyUsableFastRock &&
            tick - createdRockTick >= 2 && simMP >= 1.0 && safeAvail() >= 2) {
          const minAttackReserve = Math.min(20, Math.ceil(foe.hp + 25) * 0.11 + 4);
          if (simMP >= minAttackReserve || tick === 0) {
            const dir = findRockCreateDir(selfPosNow, foe, solidBodies, tick);
            if (dir) {
              if (pushAction({
                type: 'create',
                source: me,
                kind: 'rock',
                energy: 1,
                dx: dir.dx,
                dy: dir.dy,
                hz: 0,
                label: '星陨微岩'
              }, 1.0)) {
                createdRockTick = tick;
              }
            }
          }
        }

        // ============================================================
        // 阶段 3：血蓝熔炉（防蓝量溢出浪费 & 终局回血）
        // ============================================================
        if (avail() >= 2 && simHP < self.maxHP - 0.99) {
          const nearCap = simMP >= self.maxMP - 3.0;
          const endGame = tick >= 1410;
          const safeHeal = simMP >= 45 && !needDodge && !firedStrikeThisTick;
          if (nearCap || endGame || safeHeal) {
            const hpMissing = Math.floor(self.maxHP - simHP);
            const reserveMp = endGame ? 0 : (nearCap ? self.maxMP - 8 : 30);
            const spendable = Math.floor(Math.max(0, simMP - reserveMp));
            const pairs = Math.min(hpMissing, Math.floor(spendable / 2));
            if (pairs >= 1) {
              const amount = pairs * 2;
              pushAction({ type: 'exchange', from: 'mp', amount }, amount);
              simHP += pairs;
            }
          }
        }

        // ============================================================
        // 阶段 4：按需更新移动向量（节省 60Hz 预算）
        // ============================================================
        if (safeAvail() >= 1 && (budgetUsed + usedNow < 95 || inHotFlame)) {
          const mv = computeMoveDir(selfPosNow, foe, rocks, orbs, flames, tick);
          const dot = mv.x * lastMoveX + mv.y * lastMoveY;
          const needMoveUpdate = (tick === 0) || inHotFlame || (dot < 0.85 && tick - lastMoveTick >= 4) || (tick - lastMoveTick >= 15);
          if (needMoveUpdate) {
            pushAction({ type: 'move', x: mv.x, y: mv.y }, 0);
            lastMoveX = mv.x;
            lastMoveY = mv.y;
            lastMoveTick = tick;
          }
        }

        budgetRing[slot] = usedNow;
        budgetUsed += usedNow;
        return actions.length ? actions : null;
      }
    };
  }
};
