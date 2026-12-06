"""Re-encode a GLB's textures: opaque -> JPEG, alpha-cut -> small PNG; cap sizes. usage: glbslim.py in.glb out.glb [maxpx] [alpha_px]"""
import json, struct, sys, io, re
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]; MAX = int(sys.argv[3]) if len(sys.argv) > 3 else 1024; AMAX = int(sys.argv[4]) if len(sys.argv) > 4 else 512
d = open(src, 'rb').read()
jl = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + jl]); off = 20 + jl + 8; binb = d[off:]
views = j['bufferViews']; new = {}
normal_imgs = set(); blend_imgs = set()
MASKRE = re.compile(r'short02|eyebrow|eyelash|hair|ponytail|brow|lash', re.I); BLENDRE = re.compile(r'glass|shade', re.I)
for m in j.get('materials', []):
    bt = m.get('pbrMetallicRoughness', {}).get('baseColorTexture')
    nm = m.get('name', '')
    if BLENDRE.search(nm): m['alphaMode'] = 'BLEND'
    elif MASKRE.search(nm): m['alphaMode'] = 'MASK'; m['alphaCutoff'] = .45
    else: m['alphaMode'] = 'OPAQUE'; m.pop('alphaCutoff', None)
    if bt and m['alphaMode'] != 'OPAQUE': blend_imgs.add(j['textures'][bt['index']]['source'])
    nt = m.get('normalTexture')
    if nt: normal_imgs.add(j['textures'][nt['index']]['source'])
for i, im in enumerate(j['images']):
    bv = views[im['bufferView']]; raw = binb[bv['byteOffset']:bv['byteOffset'] + bv['byteLength']]
    img = Image.open(io.BytesIO(raw)); img.load()
    import numpy as np
    has_a = img.mode in ('RGBA', 'LA') and i in blend_imgs
    cap = AMAX if has_a else (512 if i in normal_imgs else MAX)
    if max(img.size) > cap: img = img.resize((max(1, img.width * cap // max(img.size)), max(1, img.height * cap // max(img.size))), Image.LANCZOS)
    out = io.BytesIO()
    if has_a: img.convert('RGBA').save(out, 'PNG', optimize=True); im['mimeType'] = 'image/png'
    else: img.convert('RGB').save(out, 'JPEG', quality=84, optimize=True); im['mimeType'] = 'image/jpeg'
    new[im['bufferView']] = out.getvalue(); print('img', i, img.size, im['mimeType'], len(new[im['bufferView']]), 'alpha' if has_a else '')
chunks = []; pos = 0
for k, bv in enumerate(views):
    data = new.get(k, binb[bv['byteOffset']:bv['byteOffset'] + bv['byteLength']])
    pad = (-pos) % 4; chunks.append(b'\0' * pad); pos += pad
    bv['byteOffset'] = pos; bv['byteLength'] = len(data); chunks.append(data); pos += len(data)
pad = (-pos) % 4; chunks.append(b'\0' * pad); pos += pad
j['buffers'][0]['byteLength'] = pos
js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4); bb = b''.join(chunks)
open(dst, 'wb').write(b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(bb)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(bb)) + b'BIN\0' + bb)
print('OUT', len(open(dst, 'rb').read()))
