# 熔心圆庭的 AI 选手

[打开离线游戏](../index.html)后，点「新比赛」，点蓝方或橙方的角色卡，再点下方头像。两方可以选同一个 AI，各自调整战术、加点和特效。场上的小人、头顶标记、比分牌和角落特写共用一个身份。

![AI 选人和关节小人预览](../arcane/game/lineup.png)

## 身份和美术

| 显示名 | `module.exports.ai` | 模型 |
| --- | --- | --- |
| Astra | `astra` | GPT 大，默认蓝方 |
| Opus | `opus` | Claude Opus，默认橙方 |
| Neon | `gemini` | 大 Gemini，原作的 Carbon |
| DSF | `deepseek` | DeepSeek |
| Sol | `sol` | GPT 小 |
| 氢 | `gemini_s` | 小 Gemini，Hydrogen |
| Fable | `fable` | Claude Fable |
| Grok | `grok` | xAI |
| GLM | `glm` | 智谱 |
| Kimi | `kimi` | 月之暗面 |
| 千问 | `qwen` | 通义千问 |
| MiMo | `mimo` | 小米 |
| 豆包 | `doubao` | 字节跳动，头像使用模型正面图 |

正式赛优先读取登记代号。双人练习可以在同一份 Bot 文件中指定 AI，角色名和技能名可以另取。旧交卷仍可用代号或旧昵称识别。未知选手按 A、B 身份分别借用 Astra、Opus 的外观，换边时保留。实际的配音只给识别为 Astra 且已录制的招名。详见[身份映射](../arcane/game/stage/identities.cjs)和[工坊文档](../docs/visuals.md)。

## 动作和资源

[渲染器](../arcane/game/stage/mages.js)读取原作的方块、薄片、面涂色和关节支点。构建可见表面后，在战斗中独立驱动脚步、手臂、头发、尾巴、表情和法杖。起手按法阵类型举杖、突刺、横扫或下砸。模型高度、武器长度和施法姿势都不影响裁判的碰撞与速度。

[Meow AI Arena 第 11 集《回旋镖大作战》](https://github.com/chen-006/meow-ai-arena)提供 13 套体素数据、12 张头像源图和豆包的正面预览。角色形象设计参考：小叶子XIYZ（B 站）；美术和制作：喵了个猫了个咪了个猫。见[完整署名](boomerang/CREDITS.txt)、[MIT 许可](boomerang/LICENSE)和[原图路径、摘要与图集索引](boomerang/sources.json)。

仓库已有全部运行资源。日常构建只需在根目录执行 `npm run build` 和 `npm run build:showcase`。如需从同一套上游素材重建，使用 Node.js 24、安装项目依赖，再运行下列命令。目录应含 `LICENSE`、`characters/boomerang/` 及 `boomerang/renderer/assets/avatars/`。

```sh
node characters/boomerang/pack.cjs "/素材根目录"
```

打包器逐字节复制 13 个模型文件，按眼睛位置对齐头像并合成背景。运行时按同一个图集索引取景，双击游戏、练习回放和赛事放映厅都能离线使用。模型名称和商标权利归各自权利人，使用形象不代表相关公司参与本项目。
