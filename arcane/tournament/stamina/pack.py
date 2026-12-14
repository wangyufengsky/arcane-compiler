"""用当前 0.1.8 裁判生成同版训练包。只打包明确列出的公开文件。"""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import json

here = Path(__file__).resolve().parent
root = here.parents[1]
assert json.loads((root.parent / 'package.json').read_text())['version'] == '0.1.8'
common = (root / 'workspace/PROMPT.txt').read_text()
assert 'v0.1.8' in common and 'stopPush' in common
public = [
    'workspace/examples/stamina.cjs', 'workspace/examples/triggers.cjs', 'workspace/examples/lava.cjs', 'workspace/training/check.cjs',
    'game/arena.cjs', 'game/stamina.cjs', 'game/ground.cjs', 'game/casting.cjs', 'game/balance.cjs', 'game/map.cjs', 'game/lava.cjs',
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
        assert identity in prompt and f"hp: {points}," in prompt
        (here / (tag+'.txt')).write_text(prompt)
        (here / (tag+'-复赛.txt')).write_text(
            f'《奥术编译器》熔心圆庭 v0.1.8 · 统一物理复测\n\n{identity}\n\n'
            f'请在全新目录解压随附的 Arcane-Compiler-0.1.8-{tag}.zip，按包内 PROMPT.txt 的完整规则出战。'
            '每帧 100 体力由移动和施力共用，旧版 impulse 已移除。用 Node.js 24 执行 '
            'node workspace/training/check.cjs bot.cjs 完成两侧的四局自检。技能与战术自由设计。\n')
    with ZipFile(here / ('Arcane-Compiler-0.1.8-'+tag+'.zip'),'w') as bundle:
        for name, contents in {'PROMPT.txt':prompt.encode(), **files}.items():
            info = ZipInfo(name, (2026,12,14,0,0,0))
            info.compress_type = ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            bundle.writestr(info, contents)
