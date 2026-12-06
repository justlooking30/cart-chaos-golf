#!/usr/bin/env python3
"""Wrap a .glb as a .glb.js script (base64) so it loads from file:// and from hosts that won't serve .glb.
Usage: python3 tools/glb2js.py models/daisy.glb [models/paul.glb ...]"""
import base64, os, re, sys
for p in sys.argv[1:]:
    name = os.path.basename(p)[:-4]; alias = re.sub(r'_([a-z])', lambda m: m.group(1).upper(), name)  # daisy_family -> also CCG_MODELS.daisyFamily
    b64 = base64.b64encode(open(p, 'rb').read()).decode()
    with open(p + '.js', 'w') as f:
        f.write('/* %s wrapped as base64 by tools/glb2js.py; regenerate after rebuilding the .glb */\n' % os.path.basename(p))
        f.write('window.CCG_MODELS = window.CCG_MODELS || {};\nwindow.CCG_MODELS[%r] = "%s";\n' % (name, b64))
        if alias != name: f.write('Object.defineProperty(window.CCG_MODELS, %r, { get() { return this[%r]; }, configurable: true, enumerable: false }); // camelCase alias; reads nothing once the game has freed the model\n' % (alias, name))
    print(p + '.js', os.path.getsize(p + '.js'))
