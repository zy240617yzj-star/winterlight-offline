"""只需 Python 3 标准库。构建不读取浏览器或用户的照片。"""
import base64
import hashlib
import re
from pathlib import Path

root = Path(__file__).resolve().parent
src = root / 'src'
assets = src / 'assets'

def encode(data):
    return base64.b64encode(data).decode('ascii')

def text(file):
    return file.read_text(encoding="utf-8")

def media(file):
    mime = 'image/jpeg' if file.suffix == '.jpg' else 'font/woff'
    return "data:" + mime + ";base64," + encode(file.read_bytes())

template = text(src / 'story.html')
styles = text(src / 'winter.css')
for name in ['cormorantgaramond.woff','greatvibes.woff','jetbrainsmono.woff','landscape.jpg']:
    styles = styles.replace('assets/' + name, media(assets / name))
scripts = ['score','hand-assets/runtime','tracking','library','album-codec','luminous',
           'scenery','effects','intro','sharing','film']
code = '\n;\n'.join('// '+n+'.js\n'+text(src/(n+'.js')) for n in scripts)
assert '</script' not in code.lower()
notices = [text(x) for x in sorted(assets.glob('*-OFL.txt'))]
notices.append(text(src / 'hand-assets/NOTICE.txt'))
slots = {
    'CSS': styles, 'KEY': 'base', 'PHOTOS':'', 'SHELL': encode(template.encode()),
    'PROGRAM': code, 'PICTURES':media(assets / 'album.jpg'), 'LICENSES':'\n'.join(notices)
}
html = re.sub(r'@@([A-Z]+)@@',lambda m:slots[m.group(1)],template)
(root/'index.html').write_bytes(html.encode())
digest = hashlib.sha256()
for name in ['index.html','manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png']:
    digest.update((root/name).read_bytes())
digest.update((src/'service-worker.js').read_bytes())
worker = text(src/'service-worker.js').replace('__BUILD_ID__',digest.hexdigest()[:16])
(root/'sw.js').write_bytes(worker.encode())
print('index.html ·', len(html.encode()),'bytes ·',digest.hexdigest()[:16])
