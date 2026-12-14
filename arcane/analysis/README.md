# 赛后分析

0.1.3 比赛规则见[新版参赛说明](../workspace/PROMPT.txt)。下面的独立算例保留早期接口。传送只在旧版实验中保留，正式对局禁用。

## 独立试验

运行 `node --test arcane/analysis/release.test.cjs` 验证[自由释放](../../docs/magic-tools.md#自由释放)。回调可返回 `{type:'release', target:host, amount:5}`，裁判按己方份额扣减，返回含位置、种类、能量、半径和生效时间的 `field`。可在[晴空庭院](../web-play/release.html)查看八种程序的效果。

运行 `node --test arcane/analysis/shares.test.cjs` 可复现[融合球份额试验](../../docs/magic-tools.md#融合球的施力与供能)。在首次融合前创建双方调度器，按角色 ID 登记各自的球。回调用 `myShares[host]` 查看己方份额，`self.energy` 查看整球能量，`source: host` 从己方份额付款。费用和损耗一起结算。试验也覆盖连续融合、撞石、冰火相消和零头分配。

运行 `node --test arcane/analysis/fusion.test.cjs` 可复现[融合后的程序继承](../../docs/magic-tools.md#融合后的程序继承)。两名选手用相同的实体 ID 和物体引用分别建立 `programs` 实例，己方与对方清单互换。每步用 `stepTogether(p, q)` 先取得双方观察再结算请求，随后用 `fly` 推进。发生融合时，下一步自动把两侧的程序移到同一颗新球上。回调通过 `host` 读取当前球的 ID，推自己时用 `target: host`，付款使用己方角色或其他可用来源。

运行 `node --test arcane/analysis/memory.test.cjs` 可复现[十颗火球协同包围](../../docs/magic-tools.md#私有记忆与共享记忆)。每次 `attach` 都有独立的 `local` 对象。同一选手的回调通过 `shared.get(key)` 读取计划的副本，`shared.set(key, value)` 和 `shared.delete(key)` 提交下一步生效的修改。试验用字符串键和普通数据，写入 `undefined` 等同删除。这里只验证可信回调之间的数据流，未隔离外来代码或限制内存用量。

运行 `node --test arcane/analysis/schedule.test.cjs` 可复现[调频和共享预算试验](../../docs/magic-tools.md#程序执行频率和计算预算)。每名选手单独创建一个 `programs` 实例。`const setHz = sim.attach('tracker', steer, 10)` 让追踪球每秒判断 10 次，`setHz(60)` 提频，`setHz(0)` 暂停。每个物理步调用一次 `sim.step()`，飞行由 `fly` 单独推进。`sim.used` 统计最近一秒用量，默认上限为 120 个试算单位。

[全场感知试验](programs.test.cjs)对照双方角色和自主火球在同一步看到的状态。验证隔着岩石也能读取远处的角色、魔法和地形，观察不扣魔力，已消散的实体和过期地形从下一份快照中移除。快照只复制公开字段，不携带程序、私有记忆、共享记忆或未执行指令。

运行 `node --test arcane/analysis/programs.test.cjs` 可复现[程序分工试算](../../docs/magic-tools.md#魔法程序在哪里运行)。[程序试验](programs.cjs)复用[推力、释放和扣费](magic-tools.cjs)，显式传入程序所在实体。同一步运行的程序读取同一份状态，按注册顺序结算请求。仅用可信回调演示，按回调和请求次数模拟共用预算，不能用来限制参赛代码的实际计算量。没有接入原 1v1 裁判。

在项目根目录运行 `node --test arcane/analysis/*.test.cjs`，可以复现[基础魔法与自由供能](../../docs/magic-tools.md)的算例，包括动态质量、免费滑行和不同供能方式。供能与飞行试验共用动态质量、半径和直线运动的计算。

运行 `node --test arcane/analysis/magic-tools.test.cjs` 可复现[施力与供能算例](magic-tools.test.cjs)。推力按施法距离和冲量计价，创造、推力和传送共用[魔力传输规则](../../docs/magic-tools.md#魔力传输)。程序记录里的 `cost` 是总扣款，已包含传输损耗 `loss`。角色受推后复用裁判的 `motion`，对照保持左跑指令时普通地面与冰面上的轨迹。

运行 `node --test arcane/analysis/flight.test.cjs` 可复现[飞行相消与融合](flight.cjs)。试算按时间先后处理接触，同类魔法球自动融合并守恒动量，冰火等量相消，每次接触后重算后续相遇。多个物体恰好同时接触时试算按列表顺序处理，正式赛的同刻裁决待定。

运行 `node --test arcane/analysis/rock.test.cjs` 可复现[岩石之间的碰撞](../../docs/magic-tools.md#岩石与岩石相撞)和球体连续破石。与冰火飞行共用同一个时间步，检验动量、耐久、缩小后的再次接触和剩余位移。试算只处理两次外力之间的直线运动，地面摩擦用下面的地形实验单独验证。造石扣费和投入量换算在 [magic-tools.test.cjs](magic-tools.test.cjs) 中验证。

运行 `node --test arcane/analysis/terrain.test.cjs` 可复现[地形实验](terrain.cjs)。地火和冰面在交叠处按剩余能量抵消，地火按停留时间结算，冰面改变制动和转向，岩石可以挡路、滑动和破碎。实验使用一片冰和一片火，覆盖不同施放时刻和局部重叠。

同一组测试用原型裁判检查角色相撞不扣血，另用 `rockImpact` 独立试算[角色与岩石的碰撞伤害](../../docs/magic-tools.md#角色与岩石的碰撞伤害)。后者在直线运动片段中首次接触时扣除角色生命和岩石耐久，返回角色实际损失。测试覆盖破碎后恢复通行和停止拦截魔法。试算不改变速度，未接入对战页。

## 复盘比赛

先从一场具体的对局提出问题，再用其他对局检验解释。下表可用作一段解说的工作底稿。

| 要回答的问题 | 可查的证据 |
| --- | --- |
| 观众看到了什么变化 | 局号、回放时刻、变化前后的局面 |
| 是哪段程序造成的 | 参赛版本、对应代码、裁判结算记录 |
| 选手当时想做什么 | 选手自己给出的说明或赛后复盘 |
| 换个版本还会发生吗 | 同一初始条件下的[版本对照](../README.md) |

找不到选手自述时，把对意图的解释标成推测。选片时既保留典型表现，也保留意外反转，方便观众判断精彩片段是否常见。
