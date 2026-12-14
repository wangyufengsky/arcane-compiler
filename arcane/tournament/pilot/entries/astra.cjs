// 晷羽 · 84 HP / 98 MP · 折星 / 九曜天穹 / 留蜕 / 定昼
// 先在近处给轻岩加速，再将它折到碰撞点。先手封住短闪落点，后手重定交点。
// 长闪仍可脱离封锁，失手后保留资源，等结算顺序轮换再追击。
// 只由角色施法，不给造物挂程序。每帧重新选岩，无需猜测新 ID 或判断归属。
'use strict';

const TAU = 2 * Math.PI;
const R = 1.25 / Math.sqrt(20);
const SPAWN = 1.05 + R + 0.2;
const CORNER = { x: 64.95, y: 6.55 };
const len = (x, y) => Math.hypot(x, y);
const dist = (a, b) => len(a.x - b.x, a.y - b.y);
const offset = (a, d, t) => ({ x: a.x + d * Math.cos(t), y: a.y + d * Math.sin(t) });
const warpCost = (a, b) => Math.ceil(a.mass * dist(a, b)) / 10;
const pushCost = (a, b, impulse) => Math.ceil(impulse * (20 + dist(a, b)) / 20) / 10;
const inside = (p, r) => p.x >= 6+r && p.x <= 66-r && p.y >= 5.5+r && p.y <= 29.5-r;

// 岩石未来一帧的运动线段到落点的最短距离。
function passing(s, p) {
  const dx = p.x-s.x, dy = p.y-s.y, vx = s.vx/60, vy = s.vy/60;
  const u = Math.max(0, Math.min(1, (dx*vx+dy*vy)/(vx*vx+vy*vy || 1)));
  return len(dx-vx*u, dy-vy*u);
}

module.exports = {
  name: '晷羽',
  hp: 42,
  create(side) {
    const me = side === 0 ? 'blue' : 'amber';
    const enemy = side === 0 ? 'amber' : 'blue';
    const used = [];
    let aim, lastShot = -100, lastMove = -100, phase = 0, dodged = false;

    function decide({tick, self, world}) {
      const foe = world[enemy];
      if (!foe) return [];
      const first = Math.floor(tick / 6) % 2 === side;
      const flip = tick % 6 === 5;
      const line = Math.atan2(foe.y-self.y, foe.x-self.x);
      const rocks = [], flames = [];
      for (const [id, o] of Object.entries(world)) {
        if (o.kind === 'rock') rocks.push({...o, id});
        if (o.kind === 'flame' && o.end > tick) flames.push(o);
      }
      const light = rocks.filter(s => s.mass <= 3);
      if (lastShot === tick-1 && dist(foe, aim) > 0.45) dodged = true;

      // 每秒 60 次观察，给请求留 58 次，另保留 2 次余量。预算计入所有发出的请求。
      while (used.length && used[0] <= tick-60) used.shift();
      const actions = [];
      const room = () => 58 - used.length - actions.length;
      let mp = self.mp, hp = self.hp;
      const pos = {...self}, target = {...foe};
      function add(a, cost = 0) {
        actions.push(a);
        mp = Math.round((mp-cost)*10)/10;
      }
      function fund(cost, slots, keep = 1) {
        const need = Math.max(0, Math.ceil(cost-mp-1e-8));
        if (!need) return room() >= slots;
        if (room() <= slots || hp-2*need < keep || need > self.maxMP-mp) return false;
        add({type:'exchange', from:'hp', amount:2*need}, -need);
        hp -= 2*need;
        return true;
      }

      // 只更新工作副本，按前序动作的预期落点计算距离和费用。
      function clear(p, r, ignore) {
        return inside(p,r) &&
          (ignore === me || dist(p,pos) >= r+self.r+0.001) &&
          (ignore === enemy || dist(p,target) >= r+foe.r+0.001) &&
          rocks.every(s => s.id === ignore || dist(p,s) >= r+s.r+0.001);
      }
      function blink(id, body, p) {
        add({type:'teleport', source:me, target:id, x:p.x, y:p.y}, warpCost(body,p));
        body.x = p.x;
        body.y = p.y;
      }
      function push(s, x, y, impulse) {
        if (impulse <= 0) return;
        add({type:'push', source:me, target:s.id, direction:[x,y], impulse}, pushCost(pos,s,impulse));
        const k = impulse/(s.mass*len(x,y));
        s.vx += k*x;
        s.vy += k*y;
      }
      function seed(t, label) {
        const p = offset(pos, SPAWN, t);
        if (mp < 1 || room() < 1 || !clear(p,R)) return false;
        add({type:'create', kind:'rock', energy:1, source:me, dx:Math.cos(t), dy:Math.sin(t), label}, 1);
        rocks.push({...p, r:R, mass:1, vx:0, vy:0, id:null});
        return true;
      }
      function sow(n) {
        for (let i=0; n>0 && i<24; i++) {
          if (seed(line+0.72+i*TAU*7/24, '折星')) n--;
        }
      }
      function finish() {
        if (room() > 0 && (tick >= 1438 || mp >= self.maxMP-3)) {
          const heal = Math.floor(Math.min(self.maxHP-hp, mp/2));
          if (heal > 0) add({type:'exchange', from:'mp', amount:2*heal}, 2*heal);
        }
        if (tick-lastMove >= 15 && room() > 5) {
          add({type:'move', x:-Math.cos(line), y:-Math.sin(line)});
          lastMove = tick;
        }
        for (let i=0; i<actions.length; i++) used.push(tick);
        return actions;
      }

      if (tick === 0) {
        if (first) {
          blink(enemy,target,CORNER);
          for (let i=-4; i<=4; i++) seed(i*0.42, '九曜天穹');
        } else {
          // 先回到一个已知的空位，抵御对手开局传送我方的打法。
          blink(me,pos,{x:54.96,y:17.44});
          sow(5);
        }
        return finish();
      }

      const fire = flames.some(f => dist(f,self) < f.r+0.35);
      const incoming = rocks.some(s => len(s.vx,s.vy)>7 && passing(s,self)<s.r+self.r+0.23);
      const power = foe.mp + (tick <= 6 ? Math.floor((foe.hp-1)/2) : 0);
      const danger = incoming || light.some(s => power >= s.mass*(hp+6)/10 ||
        (len(s.vx,s.vy)>hp+6 && power >= Math.max(0,dist(s,self)-4)*s.mass/10));
      const funds = () => mp + Math.max(0, Math.floor((hp-1)/2));

      function evade() {
        if (!room() || !(danger || fire)) return;
        const urgent = incoming || fire;
        if (!urgent && (funds() < 22 || (tick > 6 && mp < 8))) return;
        const arm = first && danger && room() >= 3 && (mp >= 5.4 || (tick <= 5 && funds() >= 29));
        const far = tick === 1 && !first;
        const radius = far ? 15.3 : mp < 8 && tick > 1 ? (arm ? SPAWN : 1.85) : 3.85+0.42*(phase%4);
        let best;
        for (let i=0; i<32; i++) {
          const t = line + (phase%2 ? -1 : 1)*(1.14+(phase*1.71)%0.93) + i*TAU*13/32;
          const a = offset(pos,SPAWN,t), p = offset(pos,radius,t);
          if (!clear(p,self.r,me) || (arm && !clear(a,self.r,me))) continue;
          let score = 2*Math.abs(Math.sin(t-line))-i*0.03+Math.min(3,dist(p,foe)/4);
          if (far) score -= dist(p,foe)*0.05;
          for (const f of flames) if (dist(p,f)<f.r+0.35) score -= 10+f.energy;
          for (const s of rocks) if (passing(s,p)<s.r+1.3) score -= 20;
          if (!best || score > best.score) best = {p,a,t,score};
        }
        if (!best) return;
        const {a,p,t} = best;
        const cost = arm ? warpCost(pos,a)+1+Math.ceil(10*dist(a,p))/10 : warpCost(pos,p);
        if (!fund(cost,arm ? 3 : 1,urgent ? 1 : 9)) return;
        if (arm) {
          blink(me,pos,a);
          seed(t+Math.PI,'留蜕');
        }
        if (dist(pos,p)>0.001) blink(me,pos,p);
        phase++;
      }

      // 九曜天穹。两枚内岩守住角点，余下七枚按两个半径交错排布。
      // 若敌方已闪出角落，改用场上通用的选岩与瞄准逻辑。
      function dome() {
        if (tick !== 1 || !first || dist(foe,CORNER)>0.26) return false;
        const ammo = light.filter(s => s.mass===1 && dist(s,{x:17,y:17.5})<3)
          .sort((a,b) => dist(a,foe)-dist(b,foe));
        const nearby = light.filter(s => dist(s,foe)<3);
        if (ammo.length<2) return false;
        // 避免和对手同时选中离任一方最近的岩石。
        ammo.unshift(ammo.splice(Math.floor(ammo.length*0.62),1)[0]);
        const pads = [[1.242,0.495],[0.495,1.242],[3.28,0.773],[0.773,3.28],[2.438,2.438],
                      [5.117,0.982],[0.982,5.117],[4.395,2.92],[2.92,4.395]];
        // 将对手身旁的岩石挪到外围，并预先抵消可能指向自己的推力。
        for (const s of nearby) {
          if (pads.length<=5 || mp<40) break;
          const [x,y] = pads[pads.length-1], p = {x:foe.x-x,y:foe.y+y};
          if (!clear(p,s.r,s.id)) continue;
          pads.pop();
          blink(s.id,s,p);
          const imp = Math.min(56,Math.floor((mp-48)*10/(1+dist(pos,s)/20)));
          if (imp>18 && s.mass===1 && dist(pos,ammo[0])<4) push(s,foe.x-pos.x,foe.y-pos.y,imp);
        }
        // 单岩命中时预留角色的最高速度和 7 格/秒的安全阈值。
        const v = foe.maxHP + (nearby.length ? 20 : 11);
        for (let i=0; i<pads.length && ammo.length; i++) {
          const [x,y] = pads[i], p = {x:foe.x-x,y:foe.y+y};
          const s = ammo.shift();
          if (!clear(p,s.r,s.id)) {
            if (!i) return false;
            continue;
          }
          const charge = pushCost(pos,s,v);
          const hit = i===0 || (i===1 && !nearby.length && mp>=39+charge);
          if (mp < warpCost(s,p)+5.6+(hit ? charge : 0)) break;
          if (hit) {
            push(s,x,-y,v);
            lastShot = tick;
            aim = foe;
          }
          blink(s.id,s,p);
        }
        return lastShot === tick;
      }

      // 定昼。后手将对手重新定位，留出两条相对的入射路线。
      function anchor() {
        for (let i=0; i<24; i++) {
          const p = offset(foe,4.6,line+1.97+tick*2.4+i*TAU*7/24);
          if (clear(p,foe.r,enemy) && dist(p,pos)>4.1 &&
              rocks.every(s => dist(p,s)>s.r+2.5)) return p;
        }
        return foe;
      }

      // 在可用岩石及入射角中选取总费用低的组合，扣除岩石已有的速度。
      function shot(angle, preferred) {
        let best;
        const speed = Math.min(foe.maxHP,Math.ceil(foe.hp+foe.mp/2))+20;
        for (const s of light) {
          if (s.fired) continue;
          for (let i=0; i<32; i++) {
            const t = angle+i*TAU/32;
            const p = offset(target,-(foe.r+s.r+0.003),t);
            if (!clear(p,s.r,s.id)) continue;
            const x = speed*Math.cos(t)-s.vx, y = speed*Math.sin(t)-s.vy;
            const impulse = Math.ceil(len(x,y)*s.mass);
            const cost = pushCost(pos,s,impulse)+warpCost(s,p);
            const score = cost+s.mass-(s===preferred ? 2 : 0)-(first ? 0.4 : 1.8)*Math.cos(t-angle);
            if (!best || score < best.score) best = {s,p,t,x,y,impulse,cost,score};
          }
        }
        return best;
      }
      function strike() {
        const close = light.filter(s => s.mass===1 && dist(s,self)<2.1)
          .sort((a,b) => dist(a,foe)-dist(b,foe));
        const preferred = close[Math.floor(close.length/2)];
        const lock = !first && funds()>=21 && (tick<=6 || dodged || foe.mp>=2);
        const at = lock ? anchor() : foe;
        const cost = warpCost(target,at);
        Object.assign(target,at);
        const a = shot(first ? line : line+Math.PI/2, preferred);
        Object.assign(target,foe);
        const reserve = first && danger && tick<1439 ? 3 : 0;
        const margin = cost && dodged ? Math.min(8,foe.mp) : 0;
        if (!a || !fund(a.cost+cost+reserve+margin,2+(cost ? 1 : 0)+(reserve ? 1 : 0))) return;
        if (cost) blink(enemy,target,at);
        function launch(plan) {
          const {s,p,x,y,impulse} = plan;
          push(s,x,y,impulse);
          blink(s.id,s,p);
          s.fired = true;
          aim = at;
          lastShot = tick;
        }
        launch(a);
        if (!first && mp>=29 && room()>=2) {
          const b = shot(a.t+Math.PI);
          if (b && b.cost<=mp-10) launch(b);
        }
      }

      // 角点被提前解开时，将余岩分列在交战轴两侧，拦截横向离场。
      function wings() {
        const spare = light.filter(s => !s.fired && s.mass===1 && dist(s,self)<3);
        for (const d of [3.45,-3.45,5.9,-5.9,1.45,-1.45]) {
          if (!spare.length || mp<26 || room()<5) break;
          const p = offset(foe,d,line+Math.PI/2);
          const s = spare[spare.length-1];
          if (!clear(p,s.r,s.id)) continue;
          blink(s.id,s,p);
          spare.pop();
        }
      }

      if (!first) evade();
      const wait = first && dodged && foe.mp>5 && tick<1437;
      if (room()>=2 && light.length && !wait && !dome()) {
        strike();
        if (first && tick===1 && lastShot===tick) wings();
      }
      if (first) evade();
      const reload = first && flip;
      if (tick<1439 && room()>3 && (reload || !light.some(s => !s.fired && dist(s,pos)<5))) {
        if (mp>=2 || (reload && fund(1,1,10))) sow(reload ? 2 : 1);
      }
      return finish();
    }
    return {hz:60, decide};
  }
};
