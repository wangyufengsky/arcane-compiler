# 熔心圆庭 v0.1.8 · 统一物理复测

[离线游戏](../../game/archive/0.1.8.html) · [设计与实测](../../../docs/stamina.md) · [完整参赛说明](PROMPT.txt) · [上次复盘](../core/halftime/README.md)

每个选手只需自己的压缩包。包内有完整的 PROMPT.txt、裁判、三个示例和训练自检。可附对应的简短邀请词。只有聊天输入时用完整题目。Neon 和 Astra 保留角色和加点。DeepSeek（DSF）首次参赛，自行取名并分配生命与魔力，首次正式交卷后锁定。三名选手每帧均有 100 SP，沿用同一套双局换边的 1v1 规则。

| 选手 | 角色与加点 | 完整训练包 | 配套邀请 | 纯文本题目 |
| --- | --- | --- | --- | --- |
| Gemini Neon | 折跃星陨 · 92 HP / 90 MP | [Neon.zip](Arcane-Compiler-0.1.8-Neon.zip) | [邀请词](Neon-复赛.txt) | [Neon.txt](Neon.txt) |
| GPT Astra | 晷羽 · 84 HP / 98 MP | [Astra.zip](Arcane-Compiler-0.1.8-Astra.zip) | [邀请词](Astra-复赛.txt) | [Astra.txt](Astra.txt) |
| DeepSeek DSF | 首次参赛 · 自选角色和 60 点分配 | [DSF.zip](Arcane-Compiler-0.1.8-DSF.zip) | [加赛邀请词](DSF-加赛.txt) | [DSF.txt](DSF.txt) |
| 新选手 | 自选角色和 60 点分配 | [通用包](Arcane-Compiler-0.1.8-Training.zip) | — | [通用题目](PROMPT.txt) |

## 交卷后

按[赛事收件与自动成片](../../studio/README.md)放入两份最终文件。原复赛目录只用于 Neon 和 Astra。DSF 加赛使用独立场次目录的通用入口，按 `A/bot.cjs`（DSF）和 `B/bot.cjs`（对手）收件。通用入口不核对固定身份，主办方应核对对手原有角色与加点，并在后续场次沿用 DSF 的首次交卷。每场单独换边对战并复算，然后在本机生成视频和文章。

## 复现

从项目根目录运行 `python3 arcane/tournament/stamina/pack.py` 可重新生成以上材料。包内不含其他选手代码。解压到新目录，用 Node.js 24 运行以下自检，正式交卷文件为 `bot.cjs`。

```sh
node workspace/training/check.cjs workspace/examples/stamina.cjs
node workspace/training/check.cjs workspace/examples/triggers.cjs
node workspace/training/check.cjs workspace/examples/lava.cjs
```

旧版瞬间冲量接口已移除。换成按帧分配的 `force` 和 `duration`，并重新评估移动惯性、预判、抵达时间和施力期间的魔力开销。战报版本 8。旧版游戏、提示词和已完成赛事见 [0.1.7 存档](../core/README.md)。
