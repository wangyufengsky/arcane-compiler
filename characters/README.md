# 场内角色表现

熔心圆庭使用八套[原创关节体素角色](../arcane/game/stage/mages.js)。人物有奔跑、披风摆动、眨眼、挥杖、举杖、横扫、下砸、受击和倒地动作。光效的发射点跟随杖尖。头图和切入特写使用[原创立绘](../art/eclipses/README.md)。

| 角色 | 赛事关联 |
| --- | --- |
| 星弦、烬羽 | 默认蓝橙双方，亦可在新比赛里换用其他外观 |
| 晷羽、折跃星陨 | Astra、Neon |
| 日珥、潮汐折跃师 | Sol、DSF |
| 氢曜、星棘 | 氢、Opus |

正式赛先按选手代号匹配，练习局按姓名匹配。未知角色按首局席位分配默认形象。换边后角色与技能跟随选手，名牌保留选手自定的名字。

[回旋镖一集](https://github.com/chen-006/meow-ai-arena/tree/main/boomerang/renderer)提供了角色演出和赛事镜头的风格参考。本项目未导入其角色、图片或代码。早期原型仍可查看[原像素形象](../arcane/web-play/art.js)。

早期调研参考 [Meow AI Arena 第 10 集起的体素小人](https://github.com/chen-006/meow-ai-arena/tree/c82243dacb86d62c3570a0054a05b5e7e0b33bef/characters)。原目录提供 GLB、方块数据和预览图。此处仅记录来源，尚未导入模型。

上游[署名说明](https://github.com/chen-006/meow-ai-arena/blob/c82243dacb86d62c3570a0054a05b5e7e0b33bef/characters/CREDITS.md)注明了形象设计参考小叶子XIYZ（B 站），美术和制作由喵了个猫了个咪了个猫完成。使用相关素材时按该页原文署名，附[仓库链接](https://github.com/chen-006/meow-ai-arena)，保留[版权与许可声明](https://github.com/chen-006/meow-ai-arena/blob/c82243dacb86d62c3570a0054a05b5e7e0b33bef/LICENSE)。

基础移速对所有小人一致。加速等状态以[裁判回放](../arcane/replays/README.md)为准，角色模型的身高、动作快慢和武器外观均不改变判定。
