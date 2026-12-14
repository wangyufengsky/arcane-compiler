# v0.1.7 中场复赛

[六局离线回放](replay.html) · [正式两局无声视频](Halftime.mp4) · [统计与复盘](REPORT.md) · [Neon 反馈](feedback/neon.txt) · [Astra 反馈](feedback/astra.txt) · [上轮](../README.md)

直接打开 replay.html，默认进入正式首局。右上角可换组，蓝橙代表当前局的站位，三组单独计分。方向键逐帧，Shift 配合方向键跳一秒。每局八个关键帧，点击生命曲线或事件也可以定位。彩线是冰针的实际轨迹，圈线标记碰撞位置，金圈跟踪被对手推动后撞回创造者的那块岩石。标注可以关闭。视频保留正式两局完整过程，增加关键帧定格和文字解说，无配音。

| 场次 | 配对 | 蓝方顺序 | 计入复赛 |
|---|---|---|---|
| [1](replay.html#1-0)、[2](replay.html#2-0) | 对照 A | 新 Neon、旧 Astra | 否 |
| [3](replay.html#3-0)、[4](replay.html#4-0) | 对照 B | 旧 Neon、新 Astra | 否 |
| [5](replay.html#5-0)、[6](replay.html#6-0) | 正式 | 新 Neon、新 Astra | 是 |

## 本地复验

在本目录使用 Node.js 24。新稿在 entries，旧稿在上级目录的 entries。裁判直接解压自原版训练包。四份源码与训练包均按 SHA-256 核对，角色固定为折跃星陨 92 HP / 90 MP 与晷羽 84 HP / 98 MP。每场从独立进程开始，不跨局传递记忆。

```sh
node run.cjs
node stats.cjs
node build-replay.cjs
```

run.cjs 为每场单独执行正赛、原样复验和观察局。只有观察局记录额外的请求和物体接触数据。完整帧、事件和胜负摘要必须一致，观察到的每次撞击及损血也要与正赛事件逐条吻合。正式局编号沿用实际运行顺序 5、6。裁判的第 0 帧为初始状态，决策 tick 为 t 的动作结算在第 t + 1 帧。

[赛果与哈希](results/results.json) · [命中明细](results/stats.json)。results 中的 game、trace、contacts 分别记录完整对局、请求和接触点，数字后缀对应上表场次。已配置 playwright-core 与 Chromium 时可运行 `node verify.cjs`。导出视频还需要 FFmpeg，可运行 `node video.cjs /tmp/arcane-halftime-new.mp4` 输出到新文件。
