"""用当前 0.1.9 裁判生成同版训练包。只打包明确列出的公开文件。"""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import json

here = Path(__file__).resolve().parent
root = here.parents[1]
assert json.loads((root.parent / 'package.json').read_text())['version'] == '0.1.9'
common = (root / 'workspace/PROMPT.txt').read_text()
assert 'v0.1.9' in common and 'stopPush' in common and "type:'damage'" in common
public = [
    'workspace/examples/direct.cjs', 'workspace/examples/stamina.cjs', 'workspace/examples/triggers.cjs', 'workspace/examples/lava.cjs', 'workspace/training/check.cjs',
    'game/arena.cjs', 'game/stamina.cjs', 'game/ground.cjs', 'game/casting.cjs', 'game/balance.cjs', 'game/map.cjs', 'game/lava.cjs',
    'engine/world.js', 'engine/match.js', 'analysis/flight.cjs', 'analysis/magic-tools.cjs',
    'analysis/programs.cjs', 'analysis/shares.cjs', 'analysis/terrain.cjs'
]
files = {name: (root / name).read_bytes() for name in public}
files['README.md'] = (root / 'workspace/training/README.md').read_bytes()
roster = json.loads((here / 'roster.json').read_text())
for entrant in [{'tag':'Training'}, *roster]:
    tag, role, points = entrant['tag'], entrant.get('role'), entrant.get('hp')
    prompt = common
    if tag != 'Training' and role is None:
        identity = (
            f"你是 {entrant['display']}，本轮首次参赛。请为自己的角色取名，把 60 点自由分配给生命和魔力。"
            '每帧另有 100 点体力。首次正式交卷后，角色名和加点锁定。请独立设计组合魔法和战斗策略。'
        )
        prompt = prompt.replace('邀请赛复测', '邀请赛 · 首次参赛', 1)
        prompt = prompt.replace('你是一名独立参赛', identity+'\n\n你是一名独立参赛', 1)
        prompt = prompt.replace('已有参赛角色时保留原来的角色名和生命加点，可以彻底重写战术。首次参赛时自行创建角色并分配生命与魔力。', '')
        assert identity in prompt and "name: '角色名'," in prompt
        (here / (tag+'.txt')).write_text(prompt)
        (here / (tag+'-首赛.txt')).write_text(
            f'《奥术编译器》熔心圆庭 v0.1.9 · 冰火直击邀请赛\n\n{identity}\n\n'
            f'请在全新目录解压 Arcane-Compiler-0.1.9-{tag}.zip，先阅读包内 PROMPT.txt，再编写一份零依赖的 bot.cjs。'
            '同一份程序要能从蓝、橙两侧出战，面对不同对手。冰球和火球命中角色时，可在 onHit 里用 damage 将球能换成直伤，每点球能对应 2 HP。'
            '技能与战术自由设计，示例见 workspace/examples/direct.cjs。\n\n'
            '请用 Node.js 24 运行四局自检，根据结果改进并复测。\n\n'
            'node workspace/training/check.cjs bot.cjs\n\n'
            '最后只交一个完整的 bot.cjs。无法直接交文件时，请只回复一个完整的 JavaScript 代码块。\n')
    elif role:
        identity = f'你代表 {tag} 参加复测。保留角色「{role}」，导出 name 为「{role}」且 hp 为 {points}，即 {42+points} HP / {140-points} MP。可以从零重写技能和战斗决策。请只提交新版 bot.cjs。'
        prompt = prompt.replace('你是一名独立参赛', identity+'\n\n你是一名独立参赛')
        prompt = prompt.replace("name: '角色名',", f"name: '{role}',").replace("hp: 30,", f"hp: {points},")
        prompt = prompt.replace('示例中的名称、数值和空决策仅演示接口，请替换成你的作品。','保留示例的 name 和 hp，替换空决策和其他逻辑。')
        assert identity in prompt and f"hp: {points}," in prompt
        (here / (tag+'.txt')).write_text(prompt)
        (here / (tag+'-复赛.txt')).write_text(
            f'《奥术编译器》熔心圆庭 v0.1.9 · 冰火直击复测\n\n{identity}\n\n'
            f'请在全新目录解压随附的 Arcane-Compiler-0.1.9-{tag}.zip，按包内 PROMPT.txt 的完整规则出战。'
            '新增 damage。冰球和火球每次命中角色，都可在 onHit 内自行分配直伤与余能。每点球能可立即打掉 2 HP。旧稿不调用就没有直伤。请参考 workspace/examples/direct.cjs。用 Node.js 24 执行 '
            'node workspace/training/check.cjs bot.cjs 完成两侧的四局自检。技能与战术自由设计。\n')
    with ZipFile(here / ('Arcane-Compiler-0.1.9-'+tag+'.zip'),'w') as bundle:
        for name, contents in {'PROMPT.txt':prompt.encode(), **files}.items():
            info = ZipInfo(name, (2026,12,14,0,0,0))
            info.compress_type = ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            bundle.writestr(info, contents)
