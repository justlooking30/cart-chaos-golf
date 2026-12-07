# Edit decision list shared by edit.py (video) and audio.py (soundtrack). Frames are shot-frames at 30 fps.
FPS = 30
# name, first frame, last frame (exclusive), crossfade into this shot (seconds), caption
SEGS = [
    ('s1_open',   0, 240, 0.0,  None),
    ('s2_tee',    0, 205, 0.5,  'Nail the shot...'),
    ('s3_daisy',  0, 180, 0.4,  "...and Daisy's thrilled for you."),
    ('s4_bad',    0, 290, 0.4,  "Miss it? She's running you over."),
    ('s5_paul',   0, 205, 0.4,  'Or tee off against Paul. Jolly good.'),
    ('s6_fly',    0, 195, 0.4,  'Floor it. Hit 120 mph. Grow wings.'),
    ('s6b_volcano', 0, 100, 0.4, 'Fly over the secret volcano island.'),
    ('s7a_boat',  0, 75,  0.4,  'Fish. Race. Order a drink.'),
    ('s7b_trial', 0, 65,  0.08, None),
    ('s7c_board', 0, 55,  0.08, None),
    ('s7d_drinks',0, 55,  0.08, None),
    ('s8_end',    0, 240, 0.5,  None),
]
def layout():
    """-> list of dicts with global start time (s), duration (s)"""
    out, t = [], 0.0
    for name, f0, f1, xf, cap in SEGS:
        dur = (f1 - f0) / FPS
        start = max(0.0, t - xf) if out else 0.0
        out.append(dict(name=name, f0=f0, f1=f1, start=start, dur=dur, xf=xf, cap=cap))
        t = start + dur
    return out, t
if __name__ == '__main__':
    L, T = layout()
    for s in L: print(f"{s['name']:12s} {s['start']:6.2f}s  dur {s['dur']:.2f}")
    print('total', round(T, 2))
