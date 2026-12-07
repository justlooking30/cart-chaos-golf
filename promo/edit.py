#!/usr/bin/env python3
"""Assembles frames/<shot>/*.jpg + audio/mix.wav into the trailer with ffmpeg (crossfades, captions, grade, H.264).
usage: python3 edit.py [--res 1080|720] [--crf 20] [--out file.mp4]"""
import os, subprocess, sys
from timeline import layout, FPS
HERE = os.path.dirname(os.path.abspath(__file__))
a = sys.argv[1:]; opt = lambda k, d: a[a.index('--' + k) + 1] if '--' + k in a else d
res = int(opt('res', 1080)); crf = opt('crf', '20'); out = opt('out', os.path.join(HERE, 'cart-chaos-golf-trailer-v2.mp4'))
W, H = (1920, 1080) if res == 1080 else (1280, 720)
L, TOTAL = layout()
FONT = os.path.join(os.path.dirname(HERE), 'vendor/fonts/Fredoka-Bold.ttf')
cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-stats']; flt = []
for i, s in enumerate(L):
    cmd += ['-framerate', str(FPS), '-start_number', str(s['f0']), '-i', os.path.join(HERE, 'frames', s['name'], '%05d.jpg')]
cmd += ['-i', os.path.join(HERE, 'audio', 'mix.wav')]
for i, s in enumerate(L):
    n = s['f1'] - s['f0']; f = f"[{i}:v]trim=end_frame={n},setpts=PTS-STARTPTS,fps={FPS},scale={W}:{H}:flags=lanczos,format=yuv420p"
    f += ",eq=contrast=1.05:saturation=1.1,vignette=PI/6"
    if s['cap']:
        t = s['cap'].replace("'", '’').replace(':', '\\:'); d = s['dur']
        a0, a1 = .45, min(d - .25, 3.2 if s['name'] != 's7a_boat' else d + 5.0)
        alpha = f"if(lt(t,{a0}),0,if(lt(t,{a0+.3}),(t-{a0})/.3,if(lt(t,{a1-.3}),1,if(lt(t,{a1}),({a1}-t)/.3,0))))"
        fs = int(H * .058)
        f += f",drawtext=fontfile='{FONT}':text='{t}':fontsize={fs}:fontcolor=white@1:alpha='{alpha}':borderw=0:shadowcolor=black@0.7:shadowx=3:shadowy=3:x=(w-text_w)/2:y=h-{int(H*.14)}"
    flt.append(f + f"[v{i}]")
prev = 'v0'; acc = L[0]['dur']
for i in range(1, len(L)):
    xf = L[i]['xf'] or .04; off = L[i]['start']
    flt.append(f"[{prev}][v{i}]xfade=transition=fade:duration={xf}:offset={off:.3f}[x{i}]"); prev = f'x{i}'
flt.append(f"[{prev}]fade=t=in:st=0:d=0.5,fade=t=out:st={TOTAL-1.2:.2f}:d=1.2[vout]")
cmd += ['-filter_complex', ';'.join(flt), '-map', '[vout]', '-map', f'{len(L)}:a', '-t', f'{TOTAL:.3f}',
        '-c:v', 'libx264', '-preset', 'slow', '-crf', crf, '-maxrate', '4.6M' if res == 1080 else '2.6M', '-bufsize', '9M', '-pix_fmt', 'yuv420p', '-r', str(FPS),
        '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out]
print(' '.join(cmd[:6]), '...'); subprocess.run(cmd, check=True); print(out, round(os.path.getsize(out) / 1e6, 1), 'MB')
