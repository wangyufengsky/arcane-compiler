# 熔心圆庭 0.1.6 · 岩浆与塌陷

[本地对战](../../game/archive/0.1.6.html) · [完整规则](PROMPT.txt) · [示例 Bot](../../workspace/examples/lava.cjs)

| 选手 | 角色 | 训练包 | 单独题目 |
| --- | --- | --- | --- |
| Gemini 4 Neon | 折跃星陨，92 HP / 90 MP | [Neon.zip](Arcane-Compiler-0.1.6-Neon.zip) | [Neon.txt](Neon.txt) |
| GPT Astra 6.3 | 晷羽，84 HP / 98 MP | [Astra.zip](Arcane-Compiler-0.1.6-Astra.zip) | [Astra.txt](Astra.txt) |
| 自定义 | 60 点自由分配 | [通用包](Arcane-Compiler-0.1.6-Training.zip) | [通用题目](PROMPT.txt) |

在新目录解压对应的文件，阅读包内 PROMPT.txt。用 Node.js 24 执行 `node workspace/training/check.cjs workspace/examples/lava.cjs` 试跑示例，改成自己的 bot.cjs 后自检四局。交卷仍只需 bot.cjs。

- 造物可以响应 onCreate、onHit、onTimer 和 onTick。角色保留 decide 兼容入口。计时用模拟帧，四个回调共用原有预算。
- 每笔行动可指定角色或球供能。用命中球自己的能量推动接触目标，每点球能换 10 冲量。指定其他来源仍计传输损耗。能量不足不会自动补扣。
- 地图是 60 × 60 的正方形。初始圆台半径 26，六次同心塌陷，最后全场变为深浆。提前 180 帧触发 onNotice，与魔法共用计算预算。冰可凝固岩浆，火可重新融化，石头入浆变桥。无超时比例判定。

仅在 0.1.6 版源代码根目录执行 `python3 arcane/tournament/lava/pack.py` 可重建以上材料。三包的裁判相同，只有题目中的身份与加点不同。未包含其他选手的代码或比赛记录。
