"""冻结的 0.1.9 训练包加离线特效工坊。只引入列明的公开源码和成品。"""
from hashlib import sha256
from pathlib import Path
from subprocess import check_output
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

here = Path(__file__).resolve().parent
root = here.parents[1]
original = here.parent / 'direct/Arcane-Compiler-0.1.9-Training.zip'
digest = '6a34bba19005c71468c9aa7fad6334e6ef00f336180ebefc444179ec1a29906c'
if sha256(original.read_bytes()).hexdigest() != digest:
    raise ValueError('0.1.9 训练包与正式裁判不一致')
with ZipFile(original) as z:
    files = {name: z.read(name) for name in z.namelist()}

brief = (here / 'brief.txt').read_text().strip()
old = '角色美术、网页、裁判和赛后展示由主办方负责。'
prompt = files['PROMPT.txt'].decode()
if old not in prompt:
    raise ValueError('未找到原题的美术说明')
files['PROMPT.txt'] = prompt.replace(old, '\n\n' + brief).encode()
files['README.md'] = (here / 'START.md').read_bytes()
files['VISUALS.md'] = (root.parent / 'docs/visuals.md').read_bytes()
for name in ['workspace/examples/starweaver.cjs', 'workspace/examples/phoenix.cjs',
             'workspace/training/preview.cjs', 'game/stage/effects.cjs', 'game/stage/identities.cjs']:
    files[name] = (root / name).read_bytes()

for name in ['LICENSE', 'CREDITS.txt']:
    credit = 'characters/boomerang/' + name
    files[credit] = (root.parent / credit).read_bytes()

def node(expr):
    return check_output(['node', '-e', 'process.stdout.write(' + expr + ')'], cwd=root)

files['workspace/training/viewer.tpl'] = node("require('./renderer/studio.cjs').viewerTemplate()")
files['特效工坊.html'] = node("require('./game/build.cjs').render()").replace(
    b'<html lang="zh-CN">', b'<html lang="zh-CN" data-workshop>', 1)
assert b'data-workshop>' in files['特效工坊.html']
out = here / 'Arcane-Compiler-0.1.9-Showcase.zip'
with ZipFile(out, 'w') as bundle:
    for name, data in files.items():
        item = ZipInfo(name, (2026, 12, 24, 0, 0, 0))
        item.external_attr = 0o100644 << 16
        item.compress_type = ZIP_DEFLATED
        bundle.writestr(item, data)
print(out.name, len(files), 'files', sha256(out.read_bytes()).hexdigest())
