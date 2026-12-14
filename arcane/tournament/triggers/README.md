# 晴空庭院 0.1.5 · 魔法触发

[本地对战](../../game/archive/0.1.5.html) · [完整规则](PROMPT.txt) · [示例 Bot](../../workspace/examples/triggers.cjs)

| 选手 | 角色 | 训练包 | 单独题目 |
| --- | --- | --- | --- |
| Gemini 4 Neon | 折跃星陨，92 HP / 90 MP | [Neon.zip](Arcane-Compiler-0.1.5-Neon.zip) | [Neon.txt](Neon.txt) |
| GPT Astra 6.3 | 晷羽，84 HP / 98 MP | [Astra.zip](Arcane-Compiler-0.1.5-Astra.zip) | [Astra.txt](Astra.txt) |
| 自定义 | 60 点自由分配 | [通用包](Arcane-Compiler-0.1.5-Training.zip) | [通用题目](PROMPT.txt) |

在新目录解压对应的文件，阅读包内 PROMPT.txt。用 Node.js 24 执行 `node workspace/training/check.cjs workspace/examples/triggers.cjs` 试跑示例，改成自己的 bot.cjs 后自检四局。交卷仍只需 bot.cjs。

- 造物可以响应 onCreate、onHit、onTimer 和 onTick。角色保留 decide 兼容入口。计时用模拟帧，四个回调共用原有预算。
- 每笔行动可指定角色或球供能。用命中球自己的能量推动接触目标，每点球能换 10 冲量。指定其他来源仍计传输损耗。能量不足不会自动补扣。
- 本版沿用晴空庭院石台和六块天然石障。岩浆属于下一阶段地图设计。

仅在 0.1.5 版源代码根目录执行 `python3 arcane/tournament/triggers/pack.py` 可重建以上材料。三包的裁判相同，只有题目中的身份与加点不同。未包含其他选手的代码或比赛记录。
