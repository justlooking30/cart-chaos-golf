#!/usr/bin/env python3
"""Shrink a GLB's textures for phones without touching its materials or nodes (#186).
Opaque material -> JPEG q82; alpha-cut/blend -> palette PNG (256 colours with alpha); everything capped at MAXPX (default 768, normal maps 512).
usage: slim_tex.py in.glb out.glb [maxpx]      then:  npx gltfpack -i out.glb -o final.glb -c -kn -km -ke -vpf -vtf -vn 10   (see tools/optimize_models.sh)"""
import json, struct, sys, io
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]; MAX = int(sys.argv[3]) if len(sys.argv) > 3 else 768
d = open(src, 'rb').read(); jl = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + jl]); off = 20 + jl + 8; binb = d[off:]
views = j['bufferViews']; alpha = set(); normal = set()
for m in j.get('materials', []):
    bt = m.get('pbrMetallicRoughness', {}).get('baseColorTexture')
    if bt and m.get('alphaMode', 'OPAQUE') != 'OPAQUE': alpha.add(j['textures'][bt['index']]['source'])
    if m.get('normalTexture'): normal.add(j['textures'][m['normalTexture']['index']]['source'])
new = {}
for i, im in enumerate(j.get('images', [])):
    bv = views[im['bufferView']]; img = Image.open(io.BytesIO(binb[bv['byteOffset']:bv['byteOffset'] + bv['byteLength']])); img.load()
    cap = 512 if i in normal else MAX
    if max(img.size) > cap: s = cap / max(img.size); img = img.resize((max(1, round(img.width * s)), max(1, round(img.height * s))), Image.LANCZOS)
    out = io.BytesIO()
    if i in alpha: img.convert('RGBA').quantize(256, method=Image.FASTOCTREE, dither=Image.NONE).save(out, 'PNG', optimize=True); im['mimeType'] = 'image/png'
    else: img.convert('RGB').save(out, 'JPEG', quality=82, optimize=True, progressive=False); im['mimeType'] = 'image/jpeg'
    new[im['bufferView']] = out.getvalue(); print('  img', i, img.size, im['mimeType'], bv['byteLength'], '->', len(new[im['bufferView']]))
chunks = []; pos = 0
for k, bv in enumerate(views):
    data = new.get(k, binb[bv['byteOffset']:bv['byteOffset'] + bv['byteLength']])
    while pos % 4: chunks.append(b'\0'); pos += 1
    bv['byteOffset'] = pos; bv['byteLength'] = len(data); chunks.append(data); pos += len(data)
while pos % 4: chunks.append(b'\0'); pos += 1
nb = b''.join(chunks); j['buffers'][0]['byteLength'] = len(nb)
js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
open(dst, 'wb').write(b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(nb)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(nb)) + b'BIN\0' + nb)
