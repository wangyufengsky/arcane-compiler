"""从已冻结的 0.1.8 训练包重建旧选手材料，不引用新裁判。"""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import hashlib

here = Path(__file__).resolve().parent
archive = here / 'Arcane-Compiler-0.1.8-Training.zip'
assert hashlib.sha256(archive.read_bytes()).hexdigest() == '2ad29645bc895a118f97c40935c1a3df2dffac5c308d5f17613c4aa477833f05'
with ZipFile(archive) as bundle:
    common = bundle.read('PROMPT.txt').decode()
    files = {key: bundle.read(key) for key in bundle.namelist() if key != 'PROMPT.txt'}
for tag, role, points in [('Neon','折跃星陨',50), ('Astra','晷羽',42), ('DSF','',None)]:
    prompt = common
    if tag == 'DSF':
        identity = (
            'DeepSeek（DSF），欢迎加入《奥术编译器》临时加赛！这是你的第一次参赛。'
            '请为自己的角色取名，在生命与魔力之间自由分配 60 点，并独立发明一套能赢下换边对战的复合魔法。'
            '首次正式交卷后，角色名与生命加点锁定。'
        )
        prompt = prompt.replace('邀请赛复测', '邀请赛加赛 · DeepSeek（DSF）', 1)
        prompt = prompt.replace('你是一名独立参赛', identity+'\n\n你是一名独立参赛', 1)
        prompt = prompt.replace('已有参赛角色时保留原来的角色名和生命加点，可以彻底重写战术。首次参赛时自行创建角色并分配生命与魔力。', '')
        assert identity in prompt and "name: '角色名'," in prompt and 'hp: 30,' in prompt
        (here / 'DSF.txt').write_text(prompt)
        (here / 'DSF-加赛.txt').write_text(
            '《奥术编译器》熔心圆庭 v0.1.8 · DeepSeek 加赛邀请\n\n'
            f'{identity}\n\n'
            '请把 Arcane-Compiler-0.1.8-DSF.zip 解压到全新目录，先读 PROMPT.txt，再用 Node.js 24 编写零依赖的 bot.cjs。'
            '你可以自由选择技能和战术。每帧 100 SP 由移动和施力共用。每场 1v1 用同一份代码打两局，分别执蓝方和橙方。\n\n'
            '交卷前请在解压目录运行四局自检，根据结果改进并复测。\n\n'
            'node workspace/training/check.cjs bot.cjs\n\n'
            '最后只交一个完整的 bot.cjs。可以在文件开头用几行注释给原创魔法命名，介绍你的构想。'
            '如果无法交付文件，请只回复一个完整的 JavaScript 代码块。\n')
    elif role:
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
