#!/usr/bin/env python3
"""Wrap a .glb as a .glb.js script (base64) so it loads from file:// and from hosts that won't serve .glb.
Usage: python3 tools/glb2js.py models/daisy.glb [models/paul.glb ...]

The wrapped copy is packed so it gzips much smaller on the way to the player (#186); the .glb itself is left alone:
  - float vertex data is rounded to 15 mantissa bits (under 0.002% of the value, far below a pixel);
  - each vertex / index buffer view is byte-transposed (all first bytes, then all second bytes, ...), undone by glbBytes() in js/core.js;
    the views that were transposed are listed in asset.extras.ccgShuf as [bufferView, stride];
  - PNG textures are recompressed losslessly, if pyoxipng is installed (pip install pyoxipng). Same pixels either way."""
import array, base64, json, os, re, struct, sys
try:
    import oxipng
except ImportError:
    oxipng = None

SIZE = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
COUNT = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def pack(glb):
    jlen = struct.unpack_from('<I', glb, 12)[0]
    doc = json.loads(glb[20:20 + jlen])
    start = 28 + jlen
    used = {}
    for a in doc['accessors']:
        used.setdefault(a['bufferView'], a)
    pngs = {i['bufferView'] for i in doc.get('images', []) if i.get('mimeType') == 'image/png'}
    out, shuffled = bytearray(), []
    for n, view in enumerate(doc['bufferViews']):
        offset = start + view.get('byteOffset', 0)
        data = glb[offset:offset + view['byteLength']]
        acc = used.get(n)
        if n in pngs:
            if oxipng:
                data = oxipng.optimize_from_memory(data, level=4)
            else:
                print('  pyoxipng not installed: PNG textures kept as they are')
        elif acc:
            stride = view.get('byteStride') or SIZE[acc['componentType']] * COUNT[acc['type']]
            if acc['componentType'] == 5126 and acc['type'] != 'MAT4':
                words = array.array('I', data)  # (little-endian, like the file)
                data = array.array('I', (((w + 0x80) & 0xffffff00) & 0xffffffff for w in words)).tobytes()
            if len(data) % stride == 0 and stride > 1:
                data = b''.join(data[k::stride] for k in range(stride))
                shuffled.append([n, stride])
        out += b'\0' * (-len(out) % 4)
        view['byteOffset'], view['byteLength'] = len(out), len(data)
        out += data
    out += b'\0' * (-len(out) % 4)
    doc['buffers'][0]['byteLength'] = len(out)
    doc['asset'].setdefault('extras', {})['ccgShuf'] = shuffled
    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    return (struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(out)) + struct.pack('<I4s', len(text), b'JSON') + text
            + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out))


for p in sys.argv[1:]:
    name = os.path.basename(p)[:-4]; alias = re.sub(r'_([a-z])', lambda m: m.group(1).upper(), name)  # daisy_family -> also CCG_MODELS.daisyFamily
    b64 = base64.b64encode(pack(open(p, 'rb').read())).decode()
    with open(p + '.js', 'w') as f:
        f.write('/* %s packed and wrapped as base64 by tools/glb2js.py; regenerate after rebuilding the .glb */\n' % os.path.basename(p))
        f.write('window.CCG_MODELS = window.CCG_MODELS || {};\nwindow.CCG_MODELS[%r] = "%s";\n' % (name, b64))
        if alias != name: f.write('Object.defineProperty(window.CCG_MODELS, %r, { get() { return this[%r]; }, configurable: true, enumerable: false }); // camelCase alias; reads nothing once the game has freed the model\n' % (alias, name))
    print(p + '.js', os.path.getsize(p + '.js'))
