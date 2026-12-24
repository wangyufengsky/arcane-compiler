# 写一个熔心圆庭 Bot

想让招式带上专属特写，试试[Astra](starweaver.cjs)和[Opus](phoenix.cjs)。两份文件都可以完全独立参赛，`ai` 指定头像和小人，末尾的 `module.exports.effects` 描述每招的动画、特写、音效和图层。在项目根目录执行 `npm run preview` 即可离线回看。详见[工坊与示例](../../../docs/visuals.md)。

当前版本为 0.1.9，完整接口见 [PROMPT.txt](../PROMPT.txt)。用 [direct.cjs](direct.cjs) 试验命中直击、保留球能和铺冰。用 [stamina.cjs](stamina.cjs) 试验分配体力、持续施力和主动停止。用 [lava.cjs](lava.cjs) 试验接收广播、向圆心转移和脚下凝冰。用 [triggers.cjs](triggers.cjs) 试验创建即发射、命中推人、打空定时放火和周期决策。也可以从 [counter.cjs](counter.cjs) 开始。角色会花自己的魔力把迎面飞来的火球推偏，自己创造的火球则在发射后独立判断释放时间。在根目录执行下面的命令。

```sh
node arcane/workspace/training/check.cjs arcane/workspace/examples/direct.cjs
node arcane/workspace/training/check.cjs arcane/workspace/examples/stamina.cjs
node arcane/workspace/training/check.cjs arcane/workspace/examples/lava.cjs
node arcane/workspace/training/check.cjs arcane/workspace/examples/triggers.cjs
node arcane/workspace/examples/counter.cjs
```

选手对象提供名字、生命加点和 `create(side)` 工厂。每局创建独立的程序，蓝方为 0，橙方为 1。工厂可返回 `{hz, onTick}`，兼容旧写法 `{hz, decide}`。回调可以返回一条操作、按顺序执行的操作数组或空值。两侧先观察，再结算。角色行动优先顺序每 6 步轮换。施力请求在飞行前统一分配体力，按帧付费。命中后用球能推被命中者，从下一帧起按每 100 SP 花 1 球能计费。借势用 40 SP 连推 11 帧，加速 20 能量的球。详见[统一物理](../../../docs/stamina.md)。

| 回调参数 | 用途 |
| --- | --- |
| map、notice | 用 map.at(x,y) 查岩浆、桥与冰面。预警中 notice 含下一圈圆心、半径和剩余帧数，平时为 null。 |
| 体力 | 角色的 maxStamina 为 100，staminaMove 与 staminaSpell 分别是已分配给移动、施力的点数，stamina 为可供移动的点数。 |
| casting | 兼容字段，恒为 null。 |
| tick、host | 当步编号和当前宿主 ID。融合后请用回调给出的新 host。 |
| self、world | 当前宿主与所有公开物体的只读快照。角色 ID 是 blue、amber，魔力用 mp，球的能量用 energy。 |
| local | 当前这段程序自己的记忆，可原地修改。 |
| shared | 己方共享记忆，提供 get、set、delete。写入下一步可见，值会复制。 |
| myShares | 融合球 ID 对应的己方可用能量。未融合的自有球读取 self.energy。 |

| type | 主要参数与作用 |
| --- | --- |
| move | 角色设置 x、y 方向，持续到下一次修改。两个值都为 0 表示刹车。 |
| create | 指定 source 付款，kind 取 fire、ice 或 rock，energy 取正整数。球的 size 为 1 或 2，岩石用 dx、dy 指定放置方向。可挂载 onCreate、onHit、onTimer（搭配 after 帧数）、onTick（搭配 hz）。 |
| push | 用 source 供能，朝 direction 对 target 施力。force 为 1–100 体力，duration 为正整数帧，默认 1。可选 key 用于替换。 |
| stopPush | 传入 key，停止己方同名施力。 |
| release | 让球 target 在原地释放 amount，最小单位 0.1。只能消耗己方份额。 |
| exchange | 仅可从 hp 换 mp，2 HP 换 1 MP，至少保留 1 HP。 |

用自己的工厂替换示例中的 `create`，或者在根目录执行下面的代码，加入四套内置战术进行换边试赛。

```sh
node -e "const {league,roster}=require('./arcane/game/league.cjs'); console.table(league([...roster,require('./arcane/workspace/examples/counter.cjs')]).table)"
```

这里运行的是本机可信程序。示例独立于网页，改动它不会重写页面的四套战术。详见[游戏规则与调试](../../game/README.md)。
