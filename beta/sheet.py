import sys, json, glob, os
from PIL import Image, ImageDraw
tag = sys.argv[1]; cols = int(sys.argv[2]) if len(sys.argv) > 2 else 4; w = int(sys.argv[3]) if len(sys.argv) > 3 else 480
files = sorted(glob.glob(f'shots/runover_{tag}_[0-9]*.png'))
ims = [Image.open(f).convert('RGB') for f in files]
if not ims: sys.exit('none')
h = int(w * ims[0].height / ims[0].width); rows = (len(ims) + cols - 1) // cols
S = Image.new('RGB', (cols * w, rows * h), 'black')
for i, (f, im) in enumerate(zip(files, ims)):
    t = im.resize((w, h)); d = ImageDraw.Draw(t); d.rectangle([0, 0, w, 14], fill='black'); d.text((3, 1), os.path.basename(f)[len(f'runover_{tag}_') + 7:-4], fill='yellow')
    S.paste(t, ((i % cols) * w, (i // cols) * h))
out = f'shots/runover_{tag}_sheet.jpg'; S.save(out, quality=80); print(out, len(ims))
