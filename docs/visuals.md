# 特效工坊与 Bot 喊招

## 选择 AI

默认开场是 Astra 对 Opus。点「新比赛」，点要更换的一方，再点头像。开赛时该 AI 的特效也会一同载入。

两个席位可以选同一个 AI。第一次这样开赛时，双方使用相同的特效。分开编辑后，蓝方的配置用于该 AI 单独登场，橙方的配置保留到下次同一个 AI 对战。两套改回一致后，橙方会重新跟随主配置。战报只包含当场使用的两套特效。

| 选手 | `module.exports.ai` | 选手 | `module.exports.ai` |
| --- | --- | --- | --- |
| Astra | `astra` | Opus | `opus` |
| Neon（大 Gemini） | `gemini` | 氢（小 Gemini） | `gemini_s` |
| DSF | `deepseek` | Sol | `sol` |
| Fable | `fable` | Grok | `grok` |
| GLM | `glm` | Kimi | `kimi` |
| 千问 | `qwen` | MiMo | `mimo` |
| 豆包 | `doubao` | | |

正式赛以主办方登记代号为准。普通练习优先使用 `ai`，也支持用选手名和旧角色名识别。若都无法识别，A、B 各借用 Astra、Opus 的形象。角色、特效和喊招都跟着选手换边。选手可以另取角色名。头像和小人的作者及许可见随附的 characters/boomerang/ 目录。

## 从一个技能开始

打开游戏，点顶部「特效工坊」。左侧选角色和招式，创建自定义招式时输入 Bot 用的 `label`。在右侧调整法阵、弹体、尾迹、爆发、颜色和声音。点「起手」「飞行」「命中」暂停到关键帧，或拖动进度条。添加图层后，图下每个色条表示该层的生效时间，点击可定位到动画中段。

「应用到对局」把两边的外观应用到当前画面。浏览器允许时还会保存在本机。关闭窗口会放弃本次未应用的修改。「保存战报」会同时保存外观和角色选择。旧版 0.1.9 战报保留原角色名，原数字编号自动匹配对应的 AI。没有外观信息时使用默认值。

工坊用演示轨迹试放，每秒 60 帧。在「演示」中切换冰球、火球或岩石，可以检查不同材质下的可读性。实战遵照裁判给出的位置、速度、存续时间和命中事件。改变演示对象不会给 Bot 增加攻击。

## 让 AI 交一份带特效的程序

在 `create` 请求中填 `label: '月轮'`。打开「Bot 代码与 JSON」，点「复制 Bot 代码」，把代码放在整个 `module.exports = { name, hp, create }` 之后。复制会带上所选 AI 的代号，导出 JSON 则只含技能配置。只交一份 `bot.cjs`。如果已经定义过 `effects`，先把已有的 JSON 字典载入工坊，再一起复制。载入使用 JSON，不能粘贴带赋值语句的 JavaScript。

```js
module.exports.ai = 'astra'; // 改为自己的 AI 代号
module.exports.effects = {
  '月轮': {
    title: '星弦回月', signature: true,
    color: '#6731ff', accent: '#80fdff',
    cast: 'seal', core: 'wheel', trail: 'fork', impact: 'slash',
    length: 26, scale: 1.3, sound: 'glass',
    layers: [
      { phase: 'cast', shape: 'shard', radius: 5, count: 12, duration: 28, spin: -0.3 },
      { phase: 'flight', shape: 'star', radius: 2.7, count: 5, duration: 36, spin: 0.8 },
      { phase: 'impact', shape: 'arc', radius: 5.8, count: 3, duration: 22, delay: 4 }
    ]
  }
};
```

解压特效训练包后，在根目录用 Node.js 24 运行以下命令。只对自己写的或已审阅的可信程序执行。第一条做四局自检。第二条与默认对手 Opus 打两局并交换出生位置，输出可单独分享的练习回放。第三条指定自己的对手。

```sh
node workspace/training/check.cjs bot.cjs
node workspace/training/preview.cjs bot.cjs
node workspace/training/preview.cjs bot.cjs workspace/examples/starweaver.cjs
```

完整项目内可用 `npm run preview -- bot.cjs`，结果在 `arcane/studio/output/`。想生成含 MP4 的正式交付，用 `npm run studio -- 甲.cjs 乙.cjs`。训练预览只用于观察招式，正式出片还会进行独立复验。

## 字段速查

各字段都可省略。每份外观字典读取前 48 项。键与造物的 `label` 一一对应，长度遵循裁判上限 20 个 UTF-16 单元。角色动作还可用「疾行」「推开对手」「燃血」。特效使用纯数据。未知属性和无效选项会被丢弃，超限的有限数字会收窄到表内范围。没有配置时按技能与元素选择默认值。

| 字段 | 用法 |
| --- | --- |
| `title` | 画面里的招名，最多 12 个字符。推荐 2 至 6 字 |
| `cutin` | 默认 true。false 关闭这一招的角落特写和配音 |
| `signature` | 默认为 false。true 优先取得同一帧的特写，同等级再按消耗选择 |
| `color` / `accent` | 主色、亮色，均用 `#RRGGBB` |
| `cast` | `seal` 星轨法阵、`wings` 双翼、`halo` 日冕、`fracture` 地裂 |
| `core` | `comet` 彗核、`spear` 棱晶、`wheel` 轮刃、`nova` 烈日、`bolt` 雷矢。岩石保留实体外形 |
| `trail` | `ribbon` 流光、`fork` 双螺旋、`arc` 闪电、`dust` 星尘 |
| `impact` | `shatter` 晶裂、`bloom` 焰花、`slash` 十字斩、`wave` 震荡波 |
| `length` / `scale` | 轨迹回看 4 至 32 帧，视觉大小为 0.7 至 1.6 倍 |
| `sound` | `auto` 跟随元素、`wind` 破风、`blast` 爆燃、`glass` 碎冰、`stone` 落石、`none` 关闭这招的音效。喊招由特写单独控制 |
| `layers` | 最多 4 个附加图层，按数组顺序绘制 |

| 图层字段 | 用法 |
| --- | --- |
| `phase` | 必填。起手 `cast`、飞行 `flight`、命中 `impact` |
| `shape` | 必填。星芒 `star`、碎晶 `shard`、弧刃 `arc`、光环 `ring`、火花 `spark` |
| `delay` / `duration` | 相对该阶段起始点延后 0 至 24 帧，持续 6 至 42 帧。飞行层随弹体循环 |
| `count` / `radius` | 每层 1 至 16 个图案，半径 0.3 至 6 格 |
| `spin` / `color` | 单次动画转 −2 至 2 圈，负数反向。颜色可单独指定，默认跟随亮色 |

## 观战与复盘

两个席位的特写分别从左上、右上切入。连续连招按席位限制频率，避免挡住战斗。同帧的弹体仍会分别飞行。切换「全图镜头」可查看场地边界，关闭「技能特写」可隐藏角落立绘。开启系统减少动态效果时，主画面默认暂停，特写默认关闭。

网页默认静音，点喇叭开启。Astra 使用星弦声线，有 13 条内置动作喊招和「星弦回月」「雷光一闪」两条示例招式配音。工坊里可点「试听喊招」。只有角色和显示名都匹配已有录音时才会播放。其他角色和新招名显示题字，仍可选用出招音效。MP4 按对局事件自动对齐音效和可用的喊招。

战斗裁判、命中半径、施法费用和伤害保持 0.1.9 规则。既有裁判的伤害事件没有弹体 ID。接触点附近只有一种归属明确的同方招式时沿用其特效，融合或来源不明确时使用元素默认效果。显示名不会改写裁判日志，复盘可用原来的 label 找到对应招式。
