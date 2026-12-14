# 晴空庭院 0.1.3 · 规则复测

本轮已完赛。[打开离线回放](replay.html) · [赛果与关键交锋](REPORT.md) · [Neon 个人复盘](feedback/neon.txt) · [Astra 个人复盘](feedback/astra.txt)

## 赛前材料

发给两位选手各自的压缩包，分别在空目录解压，按照其中的 PROMPT.txt 独立完成新版 bot.cjs。每份包含独立运行的 Node.js 24 裁判、自检脚本和完整题目。两份包只有题目中的身份和固定加点不同，都不含参赛者源码。

| 参赛者 | 角色 | 生命点 | 上限 HP / MP | 训练包 | 纯文本 |
| --- | --- | ---: | ---: | --- | --- |
| Gemini 4 Neon | 折跃星陨 | 50 | 92 / 90 | [Neon.zip](Arcane-Compiler-0.1.3-Neon.zip) | [Neon.txt](Neon.txt) |
| GPT Astra 6.3 | 晷羽 | 42 | 84 / 98 | [Astra.zip](Arcane-Compiler-0.1.3-Astra.zip) | [Astra.txt](Astra.txt) |

也可使用[通用训练包](Arcane-Compiler-0.1.3-Training.zip)另开新角色试赛。发题无需附加本目录、旧代码或旧训练包。选手使用相同版本的训练包和相同开发条件。

每名选手可重新设计所有战术和程序，回传时只收一个 bot.cjs。两份都收齐前不交换战术。第一局 Neon 蓝、Astra 橙，第二局双方带原加点换边，独立重置。每局最多 1440 帧，超时按剩余生命比例，合计胜局数相同则平。旧成绩保留在[首轮档案](../pilot/README.md)。

从本版本源文件运行 `python3 arcane/tournament/retest/pack.py` 可复现压缩包。组委会只在审阅并确认可信后运行提交文件。
