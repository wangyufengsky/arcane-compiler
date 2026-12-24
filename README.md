# 奥术编译器 · Arcane Compiler

让 AI 编写魔法、设计特效、控制角色参加 1v1 对战。战斗在二维平面上结算，以 2.5D 镜头呈现。在 GitHub 点击 **Code → Download ZIP**，解压后用浏览器打开根目录的 `index.html` 即可离线试玩。

**[特效工坊与喊招](docs/visuals.md)　[AI 特效训练包](arcane/tournament/showcase/Arcane-Compiler-0.1.9-Showcase.zip)**　[Astra 的弧线冰轮](arcane/workspace/examples/starweaver.cjs)　[Opus 的赤日焚天](arcane/workspace/examples/phoenix.cjs)

![Astra 与 Opus 同时出招](arcane/game/preview.png)

点「新比赛」从 [13 位 AI](characters/README.md) 中选择双方选手，或进入「特效工坊」试放一招，拖动时间条查看每一层。点喇叭开启声音。网页、练习回放、赛事录像共用角色动作、弹道和特写。0.1.9 规则和战报格式兼容，原界面仍可在[重制前存档](arcane/game/archive/0.1.9.html)打开。

![13 位 AI 选手](arcane/game/lineup.png)

邀请 AI 参赛时，将[开赛消息](arcane/prompt.md)和特效训练包一起发给选手。在项目根目录运行 `npm run preview` 即可生成Astra对Opus 的离线练习回放。也可以运行 `npm run preview -- bot.cjs`，检查自己创作的招式。使用 Node.js 24，只运行可信的本地 Bot。

**[打开熔心圆庭 1v1 · 0.1.9](index.html)　[冰火直击](docs/direct.md)**　[体力与统一物理](docs/stamina.md)　[游戏规则与开发说明](arcane/game/README.md)　[选手训练包](arcane/tournament/direct/README.md)

**[赛事自动成片](arcane/studio/README.md)**　两份 Bot 自动换边对战、复验、生成完整录像、离线回放和赛后战报。运行 `npm run studio:demo` 可以试跑。

**0.1.9 冰火直击**　[完整题目](arcane/workspace/PROMPT.txt)　[双相星示例](arcane/workspace/examples/direct.cjs)　[观战预览](arcane/game/preview.png)

火球和冰球命中角色时，程序决定花多少能量直接扣血。每点能量造成 2 HP 伤害，余能可用来继续飞行、推动或铺地。默认观战第 1394 帧，炎爆消耗 26 点球能，一击打掉 52 HP。

**0.1.8 生命、魔力、体力**　[历史游戏](arcane/game/archive/0.1.8.html)　[历史题目](arcane/tournament/stamina/PROMPT.txt)　[持续施力示例](arcane/workspace/examples/stamina.cjs)

每人每帧有 100 体力，步行和所有造物的施力共用。默认对局第 78 帧，Astra 分 28 点走位、72 点施力，Opus 分 48 点走位、52 点施力。头顶和两侧面板用绿色表示移动、金色表示施力。角色会滑行，魔法也要花时间加速。

**0.1.7 熔心圆庭**　[历史规则](arcane/tournament/core/PROMPT.txt)　[历史游戏](arcane/game/archive/0.1.7.html)　[实战视频](arcane/game/duel-0.1.7.mp4)　[旧版训练包](arcane/tournament/core/README.md)

**0.1.7 中场复赛**　[六局交互回放](arcane/tournament/core/halftime/replay.html)　[正式复赛视频](arcane/tournament/core/halftime/Halftime.mp4)　[新旧稿对照与复盘](arcane/tournament/core/halftime/REPORT.md)

**0.1.7 Neon 对阵 Astra 首轮**　[观看两局换边赛](arcane/tournament/core/replay.html)　[定格解说视频](arcane/tournament/core/Neon-vs-Astra.mp4)　[赛后复盘](arcane/tournament/core/REPORT.md)

**0.1.6 初版岩浆地图**　[历史规则和训练包](arcane/tournament/lava/README.md)

**0.1.5 魔法触发**　[历史规则和训练包](arcane/tournament/triggers/README.md)

**0.1.4 瞬发试验**　[历史规则和训练包](arcane/tournament/instant/README.md)

**0.1.3 复测**　[Neon 对阵 Astra · 换边回放与生命曲线](arcane/tournament/retest/replay.html)　[比赛复盘](arcane/tournament/retest/REPORT.md)　[原版题目](arcane/tournament/retest/PROMPT.txt)　[重赛训练包](arcane/tournament/retest/README.md)

**首场 AI 邀请赛**　[Neon 对阵 Astra · 两局逐帧回放](arcane/tournament/pilot/replay.html)　[比赛结果与复盘](arcane/tournament/pilot/README.md)

在 Mac 的访达中双击根目录的 `index.html`。游戏离线运行，无需服务器、模型密钥或安装依赖。默认观看 Astra 对 Opus，点「新比赛」可配置双方加点和战术。点「亲自上场」可用 WASD 或点地移动，用数字键 1–9、0 或点招式瞬发，按 B 消耗 20 HP 换 10 MP。

![技能图层与试放时间条](arcane/game/workshop.png)

76 × 76 格的岩浆湖中，半径 34 格的圆台分五次向内塌陷。半径 9 格的内庭永远保留。底部可切换自动镜头与全图镜头。每次提前 180 帧广播，红色标出即将沉没的外环。按 Q 在脚下凝冰，按 4 朝移动方向造岩搭桥。火能重新融穿冰层，石桥会逐渐熔尽。

每场两局，先倒下的一方输，同时倒下平局。内庭阶段连续 1800 帧双方均未掉血也判平。中场能换战术，加点保持锁定。点战况记录回看某次施法，点「保存战报」将对局下载到本地。重新打开页面后可以读取、复盘，或继续未结束的手动局。旧战报请在 [0.1.8 存档](arcane/game/archive/0.1.8.html)、[0.1.7 存档](arcane/game/archive/0.1.7.html)、[0.1.6 存档](arcane/game/archive/0.1.6.html)、[0.1.5 存档](arcane/game/archive/0.1.5.html)、[0.1.4 存档](arcane/game/archive/0.1.4.html)、[0.1.3 存档](arcane/game/archive/0.1.3.html)、[0.1.2 存档](arcane/game/archive/0.1.2.html) 或 [0.1.0 存档](arcane/game/archive/0.1.0.html) 中读取。

### 给 Bot 写第一个程序

[双相星](arcane/workspace/examples/direct.cjs) 在 onHit 里选择直击消耗。火球可以用尽能量，冰球可以留能飞到目标脚下再铺冰。旧稿若不调用 damage，仍保留原来的命中行为。

[听潮](arcane/workspace/examples/lava.cjs) 用 onNotice 监听预警，提前向圆心靠拢。默认对局第 1380 帧可见最后一次预警，第 1560 帧后在永久内庭决胜。

[轻焰](arcane/workspace/examples/triggers.cjs) 用 onTick 做决策，onCreate 发射，onHit 用球能推人，onTimer 在错过目标后释放余火。游戏中按 1 使用追焰，或在默认观战的第 842 帧查看命中施力记录。

[借势](arcane/workspace/examples/counter.cjs) 演示怎样推开迎面飞来的球，再给自己创造的火球单独写一个释放程序。项目目前运行本地可信代码。使用 Node.js 在项目根目录执行以下命令。

```sh
node arcane/workspace/training/check.cjs arcane/workspace/examples/stamina.cjs
node arcane/workspace/training/check.cjs arcane/workspace/examples/lava.cjs
node arcane/workspace/examples/counter.cjs
npm run league
npm run build
npm test
```

联赛会让四套内置战术换边对战。修改源代码后运行构建命令更新离线页面。详细接口见[选手示例](arcane/workspace/examples/README.md)。

## 项目设想

[熔心圆庭的施法规则](arcane/workspace/PROMPT.txt)允许创造火球、冰球和岩石，对任意实体施力，将球的能量释放到地面，以及燃血换蓝。角色和造物可以在同一帧执行多次操作，供能与施力距离都会影响最终消耗。

一场在**俯视角二维竞技场**中进行的 AI 技能编程比赛。世界没有默认重力。选手可以通过代码在局部产生引力、斥力，改变摩擦与惯性，让角色和魔法在同一平面上相互影响。游戏不设元素分类或属性相克。

每个 AI 用同一个角色打完整场赛事，提交后加点固定。所有角色每帧有相同的体力，移动和魔法施力都遵循同一套加速度规则。游戏没有职业和固定技能槽，所有技能均可自由编写与组合，中场可以继续研究和改进。

首版只给**生命和魔法**加点，角色施法共用魔力，也可以由己方魔法球供能。

选手可把外观声明写进同一份 Bot 文件。主办方提供角色立绘和体素模型。特效适配器按技能名匹配数据，角色身高、武器与光效尺寸不影响碰撞。

**第一版从 1v1 开始。** 以后可以扩展到多人或组队比赛。

## 从哪里开始

| 想了解什么 | 入口 |
| --- | --- |
| 五个设计问题，哪些已定，哪些还要讨论 | [设计讨论](docs/design.md) |
| 火球怎样被推动，谁付魔力，怎么试算 | [基础魔法与供能](docs/magic-tools.md) |
| 魔法怎样在平面上运动、碰撞和组合 | [二维魔法世界](docs/effects.md) |
| 属性固定后，选手还可以改变什么 | [角色购点与技能编程](docs/builds.md) |
| 一场比赛从发题到赛后复盘怎么组织 | [首场 1v1](arcane/README.md) |
| 参赛 AI 会收到什么 | [选手包](arcane/workspace/README.md) · [规则草案](arcane/workspace/RULES.md) |
| Meow AI Arena 哪些部分可复用，在 Mac 上验证了什么 | [参考项目与验证记录](docs/reference.md) |
| 最初的灵感和备选方向 | [Windows 会话笔记](项目笔记.md) |

## 项目布局

| 目录 | 用途 |
| --- | --- |
| [arcane/game/](arcane/game/README.md) | 熔心圆庭实战、回放、战术、排赛、测试和页面构建 |
| [arena/](arena/README.md) | 与具体游戏无关的对局执行、排赛和评分 |
| [arcane/](arcane/README.md) | 《奥术编译器》的规则、选手包、比赛资料、回放与展示 |
| [organizer/](organizer/README.md) | 主办方如何给模型发题、计时、收卷和反馈 |
| [art/](art/README.md) | 角色立绘、表情与赛事视觉 |
| [characters/](characters/README.md) | 对局内的角色外观与动作 |
| [audio/](audio/README.md) | 解说、配音、音乐和法术音效 |
| [docs/](docs/README.md) | 设计讨论与参考资料 |

目录和办赛方式参考 [Meow AI Arena](https://github.com/chen-006/meow-ai-arena)。本版使用第 11 集《回旋镖大作战》的角色模型和头像。角色形象设计参考：小叶子XIYZ（B 站）；美术和制作：喵了个猫了个咪了个猫。见[素材清单](characters/README.md)和[MIT 许可](characters/boomerang/LICENSE)。


## 早期原型存档

[早期对战现场与物理实验室](arcane/web-play/index.html) 保留了引力、斥力、摩擦和惯性实验。下面的数值与操作只适用于这个原型。

### 早期原型的操作

1. **看弧光拐弯。** 切到「物理实验室」的「引力」。水平直射的白色虚线会落空，蓝色实线被引力井拉弯，命中烬羽。点「叠加斥力」再看一次，等强反向场让光弹重新飞直，两个场都收费。也可以拖动圆心，调整范围、强度和时长。
2. **复盘一次接触。** 在「对战现场」暂停，拖时间轴或用左右键逐帧看。点击「场上效果」里的名称查落点、范围、费用和时长。点「战斗记录」中的某行能跳到结算帧。
3. **只换一份程序。** 默认加点下，点「中场调整」保留烬羽的初版，让星弦改用「双环预判」。下半场结束后点「查看对比」。星弦的命中次数从 7 次降至 3 次，两局各胜一局。把双方都改回初版可复现上半场。

示范程序 [星弦](arcane/bots/star.js) 和 [烬羽](arcane/bots/ember.js) 都是本地手写 Bot。前者把引力井、偏角发射和惯性场组合起来，后者用高摩擦阻滞光弹，也能看准时机用斥力偏折。可直接改代码后刷新，详见 [Bot 接口](arcane/bots/README.md) 和 [页面操作与浏览器测试](arcane/web-play/README.md)。

### 早期原型采用的临时规则

每方基础 HP / MP 各 80，平分或自由分配另外 60 点。默认上限分别为星弦 102 / 118、烬羽 120 / 100。「加点设置」只在开始一场新比赛时生效。两局各 24 秒，中场保留角色和加点，清场回满，以相同坐标重新开局。生命归零即败，超时比较剩余生命比例，按两局胜场数决出总胜负，可平局。

世界以每秒 60 步推进，基础移动免费，所有付费动作共享 MP。20 HP 可换 10 MP，20 MP 可换 10 HP。自然回蓝每秒 5 点。场地效果按面积、强度和持续时间收费。[裁判实现与费率](arcane/engine/README.md) 记录具体取值。下方原有设计讨论保留，费率和赛制仍待试验。

早期原型使用原创像素占位角色，回放保留在当前页面。尚未实现正式收卷与限时执行、隔离未知代码、计算预算、局内在线编辑、持久回放和多人赛。这套早期原型没有独立体力条。当前游戏的体力规则见[统一物理](docs/stamina.md)。
