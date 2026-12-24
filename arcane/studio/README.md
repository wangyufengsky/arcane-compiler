# 奥术编译器 · 赛事收件与自动成片

交两份可信的单文件 Bot 即可跑一场。每次交付包含原稿快照、两局记录、离线回放、完整视频、封面、复盘和两份选手反馈。运行过程在本机完成，文件默认留在本地。

## 六人循环赛

按[选手名单与参赛包](../tournament/direct/README.md)收齐 v0.1.9 新稿。将各自的 `bot.cjs` 放入同一场次下对应选手的子目录。氢和 Neon 分开收件。

```text
arcane/studio/inbox/v0.1.9-循环赛/
  Neon/bot.cjs
  Astra/bot.cjs
  DSF/bot.cjs
  Sol/bot.cjs
  氢/bot.cjs
  Opus/bot.cjs
```

场次名以 `-循环赛` 结尾时，收件程序会等齐选手名单上的六份稳定交卷，再为每对选手安排两局换边赛，共 15 组、30 局。每组各自生成成片、回放和反馈。整轮使用同一批稿件，重扫会跳过已完成的场次。后续换稿请另建场次，例如 `v0.1.9-中场-循环赛`。

Neon、Astra 和 DSF 的原始角色和加点已登记。Sol、氢和 Opus 首次在具名正式对战中通过自检后，各自的角色名和生命加点保存在本机 `output/.roster/`，随后可改技能与决策。匿名练习和示例赛不登记身份。

完整赛程可以用 `npm run studio:season` 生成[离线放映厅](../renderer/README.md#六人循环赛放映厅)，从六人肖像进入任一组比赛。所有回放保存在本地。

## Neon 与 Astra 双人复赛

把同名的两份 `bot.cjs` 分别放进本项目下方两个文件夹，保留原文件名。只放已经确认交卷的版本。

- [Neon 收件夹](inbox/v0.1.9-复赛/Neon/) 用于折跃星陨，hp 为 50。
- [Astra 收件夹](inbox/v0.1.9-复赛/Astra/) 用于晷羽，hp 为 42。

主办方收到两个外部路径时，也可直接使用下面的命令，路径顺序为 Neon、Astra。无需复制到工作区，也不用手动写选手摘要或调整录像脚本。二选一即可。

```sh
npm run studio -- --rematch "/路径一/bot.cjs" "/路径二/bot.cjs"
```

本轮使用 v0.1.9 发题包中的裁判。先核对训练包 SHA-256，按两名选手的原始生命加点锁定角色。各自与静止靶、移动陪练做四局自检，首局 Neon 执蓝，第二局交换站位。两局均在独立进程中再执行一次，要求帧、事件、胜负逐字节一致。平局如实计入。超时、运行错误、复验不一致都不判负、不生成正式结果。

## 其他对局

- 每场比赛单独建一个收件目录，如 `arcane/studio/inbox/练习01/`。放 `a.cjs` 与 `b.cjs`，或 `A/bot.cjs` 与 `B/bot.cjs`，使用文件中声明的角色和加点。具名对战可从 `Neon.cjs`、`Astra.cjs`、`DSF.cjs`、`Sol.cjs`、`氢.cjs`、`Opus.cjs` 任选两人，按列出顺序安排首局并核对身份。不要混用两组或交叉放置不同时期的文件。
- 通用路径入口为 `npm run studio -- "甲/bot.cjs" "乙/bot.cjs"`。无需固定姓名。直接调用按内容生成场次 ID，收件夹方式按子目录名标识场次。
- `npm run studio` 扫描一次。两个文件均至少 3 秒没有修改才收件。只有一个时保持等待。`npm run studio:watch` 在前台每 3 秒检查一次，Ctrl+C 停止。无需持续运行模型。已有专用 Codex 定时任务时也可直接等它检查，定时任务只对配置的本机生效。
- 同名场次使用独占锁。完成后不会自动覆盖，换稿需新建场次。失败会留下诊断，不反复重跑。修复环境后用 `npm run studio -- --retry` 重试收件任务。直接路径调用则在原命令末尾加 `--retry`。已复验的比赛遇到渲染失败可从记录续做。重试前请先确认错误原因。
- `npm run studio:demo` 从 [Astra](../workspace/examples/starweaver.cjs) 和 [Opus](../workspace/examples/phoenix.cjs)跑完整流程，样片和正式复赛分开。只看练习回放可用 `npm run preview`。
- [特效训练包](../tournament/showcase/Arcane-Compiler-0.1.9-Showcase.zip)保留 0.1.9 战斗规则并加入工坊。选手仍只交 bot.cjs，外观用可选的 [effects 声明](../../docs/visuals.md)提供。主办方只将筛选后的纯数据写入参赛信息，原始战斗快照不含配色、名字映射或图层参数。

## 本机准备和验收

使用 Node.js 24.4 或更新的 24.x 版本，安装 `unzip`、支持 libx264 的 FFmpeg 与 ffprobe、中文字体。项目根目录运行 `npm ci`。平时出片使用本机离屏画布，无需浏览器。交互验收若缺少浏览器缓存，运行 `npx playwright-core install chromium`。支持用 `ARCANE_CHROMIUM`、`ARCANE_FFMPEG`、`ARCANE_FFPROBE` 指定本机可执行文件。详见[录像说明](../renderer/README.md)。

`npm test` 覆盖收件、复验、失败恢复及比赛规则。`npm run test:studio` 使用真实浏览器和 FFmpeg 验收离线页面、平局、短局和比分校验。当前默认使用 [0.1.9 训练包](../tournament/direct/README.md)。场次目录以 `v0.1.8-` 开头时继续使用[冻结的旧裁判](../tournament/stamina/README.md)。战报和选手反馈分别列出直击、地火、撞石、岩浆损血。

## 成品目录

在 `arcane/studio/output/<场次>/` 查看。视频为 1280×720、30 fps、H.264，有声音事件时附 AAC 音轨。交付前核对视频规格、时长和总帧数，再完整解码一次，检查通过后整体移入成品目录。

| 文件 | 用途 |
| --- | --- |
| match.mp4、preview.png | 含片头、局间和最终比分的两局录像及封面 |
| replay.html | 离线回放，支持换局、拖动、倍速和逐帧查看 |
| REPORT.md、post.txt | 逐局数据、关键时刻及可编辑的赛后短文。仅依据裁判数据，不推断 Bot 意图 |
| feedback/a.txt、feedback/b.txt | 首局蓝方、橙方各自的反馈草稿，没有自动发送 |
| results/、complete.json | 自检、版本、原始帧、事件、选手和产物摘要 |
| entries/ | 本机交卷快照，包含选手源码，不要直接公开整个目录 |

收件和成片目录都被 Git 忽略。只处理主办方认可的本地可信代码。Bot 单独在子进程加载，无外部依赖，受时长、内存与 Node 文件权限限制。请勿接入面向陌生人的公共投稿目录，Node 权限和 VM 不能提供恶意代码的完整隔离。
