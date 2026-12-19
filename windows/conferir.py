"""Inspect all reachable trees and blobs. Report paths, never matching values."""
import subprocess as sp, re, sys
from pathlib import Path
def git(*args):
 return sp.check_output(['git',*args])
root=Path(__file__).resolve().parents[1]
import os
os.chdir(root)
head=git('rev-parse','HEAD').decode().strip()
out=root/'.local'
out.mkdir(exist_ok=True)
paths=set()
for rev in git('rev-list',head).splitlines():
 paths.update(git('ls-tree','-rz','--name-only',rev.decode()).decode().strip('\0').split('\0'))
bad=re.compile(r'(?i)(^|/)(?:\.env[^/]*|\.codex|\.local|\.runtime|\.venv|node_modules|logs?|backups?|sessions?|private|dados|tokens|credenciais|conexoes\.json|elevenlabs[^/]*\.json|\.ssh|\.aws|\.npmrc|dados-privados|entregas|projetos|\.mac-[a-f0-9]+|auth\.json|[^/]*(?:credentials|secrets|token)[^/]*\.json)(?:/|$)|\.(?:log|db|sqlite3?|pem|key|pfx|bak|dump|zip|p12)(?:-wal|-shm)?$')
secrets=re.compile(rb'(?:-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|(?:gh[pousr]_|github_pat_|sk-(?:proj-)?|sk_|shpat_|xoxb-)[a-zA-Z0-9_-]{25,}|AKIA[A-Z0-9]{16}|(?:postgres(?:ql)?://)[^/\s:]+:[^/\s@]{8,}@|(?i:(?:api[_-]?key|access[_-]?token|refresh[_-]?token|password|client_secret|xi-api-key)["\x27 ]{0,3}[:=]\s*["\x27][a-z0-9_.+-]{20,}))')
alerts={p for p in paths if bad.search(p)}
proc=sp.Popen(['git','cat-file','--batch'],stdin=sp.PIPE,stdout=sp.PIPE)
count=0
for item in git('rev-list','--objects',head).splitlines():
 oid,_,name=item.partition(b' ')
 proc.stdin.write(oid+b'\n');proc.stdin.flush()
 _,typ,size=proc.stdout.readline().split()
 data=proc.stdout.read(int(size));assert proc.stdout.read(1)==b'\n'
 if typ not in (b'blob',b'commit'):continue
 count+=1
 # Unmodified upstream fixtures for synthetic logins and packed globe geometry.
 if oid.decode() in {'d48f81b859c8dfd43572f516ea59f14f2df95e7a','2feab7212749688d838fc625956844047c7da754','eba20f7793b3d571c61308b2c905e0c7a113b003','8669e62b1ab27747ef36a9a57687749b7549e83d'}:continue
 if secrets.search(data):alerts.add(name.decode() or oid.decode())
proc.stdin.close()
assert proc.wait()==0
files=git('ls-tree','-rz','--name-only',head).decode().strip('\0').split('\0')
(out/'arquivos.txt').write_text(f'{head}\n{len(files)} arquivos no commit\n'+'\n'.join(files)+'\n\nApenas no histórico\n'+'\n'.join(sorted(paths-set(files))),encoding='utf8')
print(len(files),'arquivos,',count,'objetos verificados,',len(alerts),'alertas')
for item in sorted(alerts):print(item)
if alerts:sys.exit(1)
