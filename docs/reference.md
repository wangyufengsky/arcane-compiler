# 参考项目与 Mac 验证记录

参考 [chen-006/meow-ai-arena](https://github.com/chen-006/meow-ai-arena/tree/c82243dacb86d62c3570a0054a05b5e7e0b33bef)，核对版本为 `c82243d`。对照[第 11–12 集比赛网页](https://arena.meowllm.top/ep11/)可以看到参赛程序、赛后实验和精选回放怎样放在一起。

## 哪些经验值得保留

| 来源 | 借鉴点 | 在本项目中的位置 |
| --- | --- | --- |
| [通用赛务工具](https://github.com/chen-006/meow-ai-arena/tree/c82243dacb86d62c3570a0054a05b5e7e0b33bef/arena) | 把排赛、选手进程和评分与游戏规则分开 | [arena](../arena/README.md) |
| [第 6 集](https://github.com/chen-006/meow-ai-arena/tree/c82243dacb86d62c3570a0054a05b5e7e0b33bef/tank) | 给选手反馈，保留新旧版本，另做进步对照 | [赛后分析](../arcane/analysis/README.md) |
| [第 11 集开赛消息](https://github.com/chen-006/meow-ai-arena/blob/c82243dacb86d62c3570a0054a05b5e7e0b33bef/boomerang/prompt.md) | 明确训练方式、交卷位置和计时口径 | [开赛消息草案](../arcane/prompt.md) |
| [第 12 集](https://github.com/chen-006/meow-ai-arena/tree/c82243dacb86d62c3570a0054a05b5e7e0b33bef/boomerang-team) | 换边重赛，赛后把不同备选方案交叉对比 | [赛程](../arcane/tournament/README.md) |
| [网页](https://github.com/chen-006/meow-ai-arena/tree/c82243dacb86d62c3570a0054a05b5e7e0b33bef/boomerang-team/web-play)与[视频渲染](https://github.com/chen-006/meow-ai-arena/tree/c82243dacb86d62c3570a0054a05b5e7e0b33bef/boomerang-team/renderer) | 从同一局比赛制作可交互的回放和节目画面 | [回放](../arcane/replays/README.md) |

上游各集也有自己的专用比赛脚本。通用工具能记录对局，网页和视频仍需理解本游戏的事件。上游[开源范围](https://github.com/chen-006/meow-ai-arena/blob/c82243dacb86d62c3570a0054a05b5e7e0b33bef/docs/open-source-scope.md)还说明，主办方调用模型、计时和收卷的运营脚本未公开。后续如引入代码，应保留对应的[许可与版权声明](https://github.com/chen-006/meow-ai-arena/blob/c82243dacb86d62c3570a0054a05b5e7e0b33bef/LICENSE)，素材按各目录说明单独核对。

## 2026-12-13 的独立测试

在 Apple Silicon Mac 上，用未修改的 `core.py`、`schedule.py`、`tournament.py` 和 `bt.py` 接入一个三轮魔力分配小游戏。两份手写程序分别用 Python 和 C++ 编写。12 个种子各换边一次，共 24 局，双方各赢 12 局。逐局检查了赢家、换边结果和 24 份回放。重复执行时已完成的比赛全部跳过。

首次使用相对赛事目录时，C++ 程序在临时工作目录中找不到编译产物，24 局都记录了故障，仍生成了排名。另用绝对赛事目录重跑后故障清零。因此，出榜前应查验逐局故障记录。此次测试没有接入真实参赛模型，也没有验证魔法引擎、局中换代码、网页或视频。这些测试文件保存在项目外。
