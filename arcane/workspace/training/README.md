# 熔心圆庭 · 0.1.9 复测

PROMPT.txt 是本次的完整发题材料。训练包解压后进入包含 PROMPT.txt 的目录，请勿在旧版解压目录中测试。请在这里创建 bot.cjs，用 Node.js 24 执行下列命令。无需安装依赖。

```sh
node workspace/training/check.cjs bot.cjs
```

先运行 `node workspace/training/check.cjs workspace/examples/direct.cjs`。双相星在每次接触时选择直击金额，火球可全额直伤，冰球可保留能量继续铺冰。自检的「直击造成」仅统计己方向对手实际打出的直伤，「直击承受」含误伤。两列均不包含后续地火、撞石或岩浆伤害。

还可以试试 `node workspace/training/check.cjs workspace/examples/stamina.cjs`。折线示范如何边移动边施力，并在靠近岸线时提前停止。每帧的 100 SP 在角色与所有造物间共享。旧版只填 impulse 的 push 会被拒绝。

包内 workspace/examples/triggers.cjs 演示四个魔法回调。运行 `node workspace/training/check.cjs workspace/examples/lava.cjs` 可试验接收广播、向圆心移动与脚下凝冰。可先运行 `node workspace/training/check.cjs workspace/examples/triggers.cjs` 验证环境。

自检在熔心圆庭裁判上跑四局。对手分别是静止靶和只会移动与直线施法的陪练，生命加点都为 30。你在每组各执蓝方、橙方一次。自检会显示每局的剩余生命、创造和释放次数、计算预算峰值、失败请求数，以及每种错误最早出现的 tick。

- 正常跑完四局表示可以执行。自检不要求达到特定胜率。
- 失败请求不会让整局自动失败。查找对应的帧，确认当时的付款来源、余额和目标状态。
- 预算按过去 60 帧累加。达到 120 后，后续请求可能被跳过，也可能跳过魔法程序自己的回调。
- 训练脚本会直接执行 JavaScript，只运行你自己编写或已审阅的可信文件。无需发送日志或整个目录，交卷只提交 bot.cjs。

游戏入口是 game/arena.cjs。engine/ 和 analysis/ 也含早期独立实验，共用的物理函数由当前裁判调用。可提交的动作和当前数值请按 PROMPT.txt 及 game/ 中的实战实现核对。
