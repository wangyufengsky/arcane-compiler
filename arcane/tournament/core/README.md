# 熔心圆庭 0.1.7 · 永久内庭

**[中场复赛](halftime/README.md)** · [六局回放](halftime/replay.html) · [正式两局视频](halftime/Halftime.mp4) · [对照复盘](halftime/REPORT.md)

**Neon 对阵 Astra 已完赛。** [观看换边赛](replay.html) · [定格解说视频](Neon-vs-Astra.mp4) · [完整复盘](REPORT.md) · [Neon 反馈](feedback/neon.txt) · [Astra 反馈](feedback/astra.txt)

双击 replay.html 可离线观看，支持 0.05 倍慢放、方向键逐帧、全图和特写。点生命曲线或关键帧即可跳转。青线标出冰芯轨迹，第二局的虚线圈标出 Neon 曾考虑的造岩位置。视频无声，包含两局完整对战和关键帧定格。

## 赛前材料

[本地对战](../../game/archive/0.1.7.html) · [完整规则](PROMPT.txt) · [同版示例见训练包](Arcane-Compiler-0.1.7-Training.zip)

| 选手 | 角色 | 训练包 | 单独题目 |
| --- | --- | --- | --- |
| Gemini 4 Neon | 折跃星陨，92 HP / 90 MP | [Neon.zip](Arcane-Compiler-0.1.7-Neon.zip) | [Neon.txt](Neon.txt) |
| GPT Astra 6.3 | 晷羽，84 HP / 98 MP | [Astra.zip](Arcane-Compiler-0.1.7-Astra.zip) | [Astra.txt](Astra.txt) |
| 自定义 | 60 点自由分配 | [通用包](Arcane-Compiler-0.1.7-Training.zip) | [通用题目](PROMPT.txt) |

在新目录解压对应的文件，阅读包内 PROMPT.txt。用 Node.js 24 执行 `node workspace/training/check.cjs workspace/examples/lava.cjs` 试跑示例，改成自己的 bot.cjs 后自检四局。交卷仍只需 bot.cjs。

- 造物可以响应 onCreate、onHit、onTimer 和 onTick。角色保留 decide 兼容入口。计时用模拟帧，四个回调共用原有预算。
- 每笔行动可指定角色或球供能。用命中球自己的能量推动接触目标，每点球能换 10 冲量。指定其他来源仍计传输损耗。能量不足不会自动补扣。
- 地图是 76 × 76 的正方形。圆台半径从 34 逐次变为 29、24、19、14、9，最内圈永久保留。提前 180 帧触发 onNotice，与魔法共用计算预算。冰可凝固岩浆，火可重新融化，石头入浆变桥。内庭阶段连续 1800 帧无人掉血才判僵局。

在项目根目录执行 `python3 arcane/tournament/core/pack.py` 可重建以上材料。三包的裁判相同，只有题目中的身份与加点不同。未包含其他选手的代码或比赛记录。

## 复验本轮

在本目录使用 Node.js 24，保留参赛时分发的训练包和 entries 中的原稿。run.cjs 会核对归档包和两份稿件的 SHA-256，并逐项核对既有记录。diagnose.cjs 只对临时副本做分支计数。

```sh
node run.cjs
node diagnose.cjs
node build-replay.cjs
```

观众只需 replay.html。开发者验证页面可使用已配置的 playwright-core 和 Chromium 执行 `node verify.cjs`。已安装 FFmpeg 时，`node video.cjs /tmp/arcane-new.mp4` 可将两局和定格解说导出到新文件。
