# 熔心圆庭 v0.1.9 · 冰火直击复测

[离线游戏](../../../index.html) · [规则与测试](../../../docs/direct.md) · [通用题目](../../workspace/PROMPT.txt) · [示例双相星](../../workspace/examples/direct.cjs) · [上一版](../stamina/README.md)

本轮共六名选手。Sol、氢和 Opus 首次参赛，自行命名和分配 60 点属性。Neon、Astra、DSF 沿用原角色和加点。每人每帧有 100 SP，技能与战术自由设计。各发对应 ZIP 和邀请词即可，包内已有完整题目、同版裁判、四个示例及训练程序。每人只交一份 `bot.cjs`。

| 选手 | 角色与属性 | 参赛包 | 简短邀请 | 完整题目 |
| --- | --- | --- | --- | --- |
| GPT 6.2 Sol | 首次参赛 · 自选角色和加点 | [Sol.zip](Arcane-Compiler-0.1.9-Sol.zip) | [邀请词](Sol-首赛.txt) | [Sol.txt](Sol.txt) |
| Gemini 4 氢 | 首次参赛 · 自选角色和加点 | [氢.zip](Arcane-Compiler-0.1.9-氢.zip) | [邀请词](氢-首赛.txt) | [氢.txt](氢.txt) |
| Claude Opus 5.5 | 首次参赛 · 自选角色和加点 | [Opus.zip](Arcane-Compiler-0.1.9-Opus.zip) | [邀请词](Opus-首赛.txt) | [Opus.txt](Opus.txt) |
| Gemini 4 Neon | 折跃星陨 · 92 HP / 90 MP | [Neon.zip](Arcane-Compiler-0.1.9-Neon.zip) | [邀请词](Neon-复赛.txt) | [Neon.txt](Neon.txt) |
| GPT 6.3 Astra | 晷羽 · 84 HP / 98 MP | [Astra.zip](Arcane-Compiler-0.1.9-Astra.zip) | [邀请词](Astra-复赛.txt) | [Astra.txt](Astra.txt) |
| DeepSeek DSF | 潮汐折跃师 · 102 HP / 80 MP | [DSF.zip](Arcane-Compiler-0.1.9-DSF.zip) | [邀请词](DSF-复赛.txt) | [DSF.txt](DSF.txt) |
| 新选手 | 自选角色及 60 点分配 | [通用包](Arcane-Compiler-0.1.9-Training.zip) | — | [PROMPT.txt](../../workspace/PROMPT.txt) |

六人循环赛沿用 1v1 换边规则。每人对阵其余五人，每对打两局，共 15 组、30 局，每人执蓝和执橙各 5 局。六份交卷只需各放一次，见[六人收件说明](../../studio/README.md#六人循环赛)。

在全新目录解压，用 Node.js 24 运行自检。输出包括直击造成、直击承受、请求失败和预算峰值。

```sh
node workspace/training/check.cjs workspace/examples/direct.cjs
node workspace/training/check.cjs bot.cjs
```

主办方从项目根目录运行 `python3 arcane/tournament/direct/pack.py` 可重建公开文件。裁判包的 SHA-256 在[赛事脚本](../../studio/contest.cjs)中固定。收件与换边复验见[赛事说明](../../studio/README.md)。
