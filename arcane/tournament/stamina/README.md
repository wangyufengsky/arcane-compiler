# 熔心圆庭 v0.1.8 · 统一物理复测

[离线游戏](../../../index.html) · [设计与实测](../../../docs/stamina.md) · [完整参赛说明](../../workspace/PROMPT.txt) · [上次复盘](../core/halftime/README.md)

每个选手只需自己的压缩包。包内有完整的 PROMPT.txt、裁判、三个示例和训练自检。可附对应的简短邀请词。只有聊天输入时用完整题目。两位老选手保留角色和加点，体力同为 100 SP。当前仅准备了复测材料，尚无新版参赛成绩。

| 选手 | 固定角色 | 完整训练包 | 配套邀请 | 纯文本题目 |
| --- | --- | --- | --- | --- |
| Gemini Neon | 折跃星陨 · 92 HP / 90 MP | [Neon.zip](Arcane-Compiler-0.1.8-Neon.zip) | [邀请词](Neon-复赛.txt) | [Neon.txt](Neon.txt) |
| GPT Astra | 晷羽 · 84 HP / 98 MP | [Astra.zip](Arcane-Compiler-0.1.8-Astra.zip) | [邀请词](Astra-复赛.txt) | [Astra.txt](Astra.txt) |
| 新选手 | 自选角色和 60 点分配 | [通用包](Arcane-Compiler-0.1.8-Training.zip) | — | [通用题目](../../workspace/PROMPT.txt) |

## 复现

从项目根目录运行 `python3 arcane/tournament/stamina/pack.py` 可重新生成以上材料。包内不含其他选手代码。解压到新目录，用 Node.js 24 运行以下自检，正式交卷文件为 `bot.cjs`。

```sh
node workspace/training/check.cjs workspace/examples/stamina.cjs
node workspace/training/check.cjs workspace/examples/triggers.cjs
node workspace/training/check.cjs workspace/examples/lava.cjs
```

旧版瞬间冲量接口已移除。换成按帧分配的 `force` 和 `duration`，并重新评估移动惯性、预判、抵达时间和施力期间的魔力开销。战报版本 8。旧版游戏、提示词和已完成赛事见 [0.1.7 存档](../core/README.md)。
