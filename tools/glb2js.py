#!/usr/bin/env python3
"""Wrap a .glb as a .glb.js script (base64) so it loads from file:// and from hosts that won't serve .glb.
Usage: python3 tools/glb2js.py models/daisy.glb [models/paul.glb ...]"""
import base64, os, sys
for p in sys.argv[1:]:
    name = os.path.basename(p)[:-4]
    b64 = base64.b64encode(open(p, 'rb').read()).decode()
    with open(p + '.js', 'w') as f:
        f.write('/* %s wrapped as base64 by tools/glb2js.py; regenerate after rebuilding the .glb */\n' % os.path.basename(p))
        f.write('window.CCG_MODELS = window.CCG_MODELS || {};\nwindow.CCG_MODELS[%r] = "%s";\n' % (name, b64))
    print(p + '.js', os.path.getsize(p + '.js'))
