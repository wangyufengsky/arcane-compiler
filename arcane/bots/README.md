# 选手作品

第一阶段双人邀请赛初稿与[本场冻结的裁判和赛果](../tournament/pilot/README.md)一起归档。[Neon · 折跃星陨](../tournament/pilot/entries/neon.cjs) · [Astra · 晷羽](../tournament/pilot/entries/astra.cjs)

选手在 [submission/](../workspace/submission/README.md) 里开发和交卷。主办方收卷后在这里按选手、提交版本分别保存原始作品。若选手给魔法取了名字或提供复盘说明，和对应版本放在一起。

一局比赛应能查回双方实际使用的程序。若分析时修改代码做对照，另存实验版本，保留原始提交。当前没有真实参赛作品。

## 本地手写示范

[星弦](star.js) 和 [烬羽](ember.js) 是两份手写 JS 程序，不涉及模型调用。每份都提供初版和中场版。「加点设置」由 [match.js](../engine/match.js) 管理，程序不能从观察副本直接写回角色属性。

| 程序 | 初版 | 中场可选新版 |
| --- | --- | --- |
| 星弦 | 对手脚下放引力井，略微偏角发射弧光。每 216 步一轮 | 根据速度提前 0.36 秒预判落点，18 步后追加 84 步高惯性 |
| 烬羽 | 在对手附近放高摩擦场，定时释放斥力脉冲，损血后尝试治疗 | 等有对方光弹靠近才放斥力，间隔加速闪避 |

每个版本的 `program()` 在每局开头创建决策函数。每步传入 `{ tick, time, me, foe, fields, orbs }`，分别是步号、秒数、双方角色副本、有效场和光弹副本。返回 `{ move: { x, y }, actions: [...] }`。未返回方向时按松手处理。闭包可保留记忆。例如，以下函数可以作为一个版本的 `program`，让光弹先偏离原方向，再受到引力牵引。

```js
function program() {
  return ({ tick, me, foe }) => {
    const actions = [];
    if (tick % 180 === 0) {
      const aim = Math.atan2(foe.y - me.y, foe.x - me.x);
      actions.push(
        { type: 'field', kind: 'pull', x: foe.x, y: foe.y, r: 3,
          power: 32, ticks: 144, label: '引力井' },
        { type: 'orb', angle: aim - 0.066, energy: 12, label: '弧光' }
      );
    }
    return { move: { x: 0, y: 0 }, actions };
  };
}
```

- 报价可调用 `ArcaneWorld.quote(action)`，无效付费动作返回 `Infinity`。场地 `kind` 可选 `pull`、`push`、`friction`、`inertia`。半径单位为米，`ticks` 为步数。
- `{type:'boost', factor:1.6, ticks:42}` 提升目标移速。`{type:'exchange', from:'hp', amount:20}` 从生命转入魔法，反向使用 `'mp'`。
- 光弹可声明 `merge:true`。用观察到的己方光弹 ID 提交 `{type:'split', id, angle:0.25}`，按当前速度方向左右各偏转 0.25 弧度。程序可根据轨迹、坐标或剩余寿命决定何时分裂。首版由 Bot 逐步编排实体，没有独立的任意实体回调。
- 直接在本地改动一个版本的函数并刷新页面即可试验。中场界面只切换已经加载的版本。默认对战数字是测试基准，改了示例后对应的固定结果断言也会变化。只运行自己信任的本地代码。

详细范围、能量与结算顺序见[裁判说明](../engine/README.md)。
