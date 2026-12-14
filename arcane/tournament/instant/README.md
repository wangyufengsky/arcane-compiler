# 晴空庭院 0.1.4 · 瞬发试验

本页保留 0.1.4 的原始材料。[打开 0.1.4](../../game/archive/0.1.4.html) · [上一轮赛果](../retest/REPORT.md) · [完整规则](PROMPT.txt)

| 选手 | 角色及加点 | 训练包 | 单独题目 |
| --- | --- | --- | --- |
| Gemini 4 Neon | 折跃星陨，92 HP / 90 MP | [Neon.zip](Arcane-Compiler-0.1.4-Neon.zip) | [Neon.txt](Neon.txt) |
| GPT Astra 6.3 | 晷羽，84 HP / 98 MP | [Astra.zip](Arcane-Compiler-0.1.4-Astra.zip) | [Astra.txt](Astra.txt) |

选手各自用新目录解压自己的训练包，阅读 PROMPT.txt，在 Node.js 24 环境自检后交付一个 bot.cjs。两份包只有题目中的身份和原加点不同。新选手也可使用[通用训练包](Arcane-Compiler-0.1.4-Training.zip)。

- 同帧可执行多个动作。允许为新造物设置临时别名，同次回调就能发射或释放。多次操作按顺序执行，余额不足的操作失败。
- 创造与推力费用翻倍，包含远程损耗。地火伤害翻倍，前 10 帧释放一半伤害。冰面仍能局部灭火，岩石撞击伤害不超过剩余耐久。
- 燃血只允许生命换魔力，保留至少 1 HP。传送继续禁用。旧版的持续推力、回血、取消和排队代码都需要适配。

pack.py 仅在对应版本的源文件下使用。公开文件使用白名单，包内不包含赛事提交的程序或录像。
