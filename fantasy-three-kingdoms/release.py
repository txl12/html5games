"""Package only a committed, reviewed project subtree, never runtime data."""
import hashlib, io, subprocess, sys
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo

ROOT = Path(__file__).resolve().parent
OUT = ROOT/'.cache'/'deliver'
OUT.mkdir(parents=True,exist_ok=True)
ref=sys.argv[1]
if not ref or any(ch not in 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._' for ch in ref) or ref.startswith('-'):
    raise SystemExit('Please choose a simple tag, commit hash or HEAD')
def git(*args):
    return subprocess.check_output(['git',*args],cwd=ROOT)

commit=git('rev-parse','--verify',ref+'^{commit}').decode().strip()
files={}
runtime={}
# Resolve the exact subtree before archiving. Filtering the full commit can
# lazily fetch unrelated games in a sparse clone.
prefix=git('rev-parse','--show-prefix').decode().strip().rstrip('/')
top=git('rev-parse','--show-toplevel').decode().strip()
tree=commit+':'+prefix if prefix else commit
with ZipFile(io.BytesIO(git('-C',top,'archive','--format=zip',tree))) as archive:
    for name in archive.namelist():
        if name.endswith('/') or name in ('SHA256SUMS','RELEASE-COMMIT'): continue
        p=Path(name)
        assert not p.is_absolute() and '..' not in p.parts
        if p.parts[0] == '.agents':
            if p.parts[1:3] not in (('skills','fantasy-three-kingdoms'),('skills','three-kingdoms-art')) or p.suffix != '.md':
                raise ValueError(f'Unexpected skill file: {name}')
        else:
            assert p.parts[0] in ('legacy','deploy','web','tests','docs','proof') or len(p.parts)==1
        assert name in {'.gitignore','.gitattributes','deploy/example.env'} or p.suffix.lower() in {
            '.py','.cmd','.json','.example','.service','.txt','.md','.log','.html','.css','.js','.webp','.svg','.png'},name
        files[name]=archive.read(name)
        if p.parts[0] in ('legacy','deploy','web') or (len(p.parts)==1 and p.suffix in ('.py','.json') and name not in ('release.py','play.py')):
            runtime[name]=files[name]
for label,group in [('source',files),('server',runtime)]:
    assert 'gateway.py' in group and 'web/index.html' in group
    group['RELEASE-COMMIT']=(commit+'\n').encode()
    data=io.BytesIO()
    sums=''.join(f'{hashlib.sha256(v).hexdigest()}  {k}\n' for k,v in sorted(group.items()))
    with ZipFile(data,'w') as z:
        for name,body in sorted({**group,'SHA256SUMS':sums.encode()}.items()):
            item=ZipInfo(name,(2026,1,1,0,0,0))
            item.external_attr=0o100644 << 16
            z.writestr(item,body,ZIP_DEFLATED,compresslevel=7)
    target=OUT/f'Fantasy-Three-Kingdoms-{ref}-{label}.zip'
    data=data.getvalue()
    if target.exists() and target.read_bytes()!=data: raise FileExistsError(target)
    if not target.exists(): target.write_bytes(data)
    with ZipFile(target) as z: assert not z.testzip()
    print(commit,hashlib.sha256(data).hexdigest(),len(data),target.name)
