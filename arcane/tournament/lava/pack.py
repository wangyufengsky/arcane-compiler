"""用当前 0.1.6 裁判生成同版训练包。只打包明确列出的公开文件。"""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import json

here = Path(__file__).resolve().parent
root = here.parents[1]
assert json.loads((root.parent / 'package.json').read_text())['version'] == '0.1.6'
common = (root / 'workspace/PROMPT.txt').read_text()
assert 'v0.1.6' in common
public = [
    'workspace/examples/triggers.cjs', 'workspace/examples/lava.cjs', 'workspace/training/check.cjs',
    'game/arena.cjs', 'game/ground.cjs', 'game/casting.cjs', 'game/balance.cjs', 'game/map.cjs', 'game/lava.cjs',
    'engine/world.js', 'engine/match.js', 'analysis/flight.cjs', 'analysis/magic-tools.cjs',
    'analysis/programs.cjs', 'analysis/shares.cjs', 'analysis/terrain.cjs'
]
files = {name: (root / name).read_bytes() for name in public}
files['README.md'] = (root / 'workspace/training/README.md').read_bytes()
for tag, role, points in [('Training', '', None), ('Neon','折跃星陨',50), ('Astra','晷羽',42)]:
    prompt = common
    if role:
        identity = f'你代表 {tag} 参加复测。保留角色「{role}」，导出 name 为「{role}」且 hp 为 {points}，即 {42+points} HP / {140-points} MP。可以从零重写技能和战斗决策。请只提交新版 bot.cjs。'
        prompt = prompt.replace('你是一名独立参赛', identity+'\n\n你是一名独立参赛')
        prompt = prompt.replace("name: '角色名',", f"name: '{role}',").replace("hp: 30,", f"hp: {points},")
        prompt = prompt.replace('示例中的名称、数值和空决策仅演示接口，请替换成你的作品。','保留示例的 name 和 hp，替换空决策和其他逻辑。')
        (here / (tag+'.txt')).write_text(prompt)
    with ZipFile(here / ('Arcane-Compiler-0.1.6-'+tag+'.zip'),'w') as bundle:
        for name, contents in {'PROMPT.txt':prompt.encode(), **files}.items():
            info = ZipInfo(name, (2026,12,14,0,0,0))
            info.compress_type = ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            bundle.writestr(info, contents)
