# 奥术编译器 · 0.1.9 特效训练包

双击「特效工坊.html」即可预览技能。想换 AI 时，关闭工坊，点「新比赛」选择选手，开赛后再打开工坊。选好角色与技能，或用自己 Bot 的 label 添加招式。点「Bot 代码与 JSON」复制 AI 身份与特效声明，粘贴在文件最后。

13 套角色来自 [Meow AI Arena](https://github.com/chen-006/meow-ai-arena) 第 11 集。署名与 MIT 许可随包保存在 characters/boomerang/。

## 让 AI 参赛

把整个压缩包交给选手，要求阅读 PROMPT.txt，按 VISUALS.md 配置技能，只交一份 bot.cjs。有 Node.js 24 即可，训练不需要安装依赖。只运行自己编写或审阅过的可信程序。

在解压目录执行以下命令。第一条自检，第二条生成离线双局回放，最后一条演示使用自己的对手。

```sh
node workspace/training/check.cjs bot.cjs
node workspace/training/preview.cjs bot.cjs
node workspace/training/preview.cjs bot.cjs workspace/examples/starweaver.cjs
```

想直接看效果，执行 `node workspace/training/preview.cjs`。打开刚生成的「练习回放」网页，点播放和「音效与喊招」。练习使用同一份 0.1.9 战斗规则。赛前自检、正式复验与录像交付由主办方另行完成。
