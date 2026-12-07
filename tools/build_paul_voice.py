"""Records Paul's lines (tools/paul_lines.json) with the open-source Kokoro-82M TTS model (Apache-2.0)
into voices/voice-paul.js (window.PAUL_CLIPS, keyed by voiceKey(clean(text)) exactly as js/paul.js speakPaul does).
Paul is a British man: Kokoro voice bm_george, British English (lang en-gb).
Run: cd <kokoro dir> && ./venv/bin/python -I <repo>/tools/build_paul_voice.py <kokoro dir> <repo>/tools/paul_lines.json <repo>/voices [--merge]
--merge keeps the clips already in voices/voice-paul.js and records only the lines that have none (a few new lines in seconds instead of a full rebuild).
The kokoro dir holds model/model.onnx and voices/<VOICE>.bin (from onnx-community/Kokoro-82M-v1.0-ONNX)."""
import sys, json, re, base64, subprocess, io, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
K, LINES, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
MERGE = '--merge' in sys.argv[4:]
EMOJI = re.compile('[\U0001F000-\U0001FFFF☀-➿️]')
def clean(t):  # must match speakPaul() in js/paul.js
    t = EMOJI.sub('', t).replace('...', ', ')
    t = re.sub(r'\b([A-Z]{2,})\b', lambda m: m.group(1) if m.group(1) == 'I' else m.group(1).lower(), t)
    return re.sub(r'\s+', ' ', t).strip()
def key(t):  # FNV-1a over UTF-16 code units, same as voiceKey() in js/audio.js
    h = 0x811c9dc5
    b = t.encode('utf-16-le')
    for i in range(0, len(b), 2):
        h ^= b[i] | (b[i + 1] << 8); h = (h * 0x01000193) & 0xffffffff
    return format(h, '08x')
VOICE = 'bm_george'  # British male; alternatives: bm_lewis, bm_daniel, bm_fable
LANG = 'en-gb'       # British pronunciation
voices = {'paul': (VOICE, 0.97, 1.05)}  # (kokoro voice, calm speed, excited speed)
np.savez(f'{K}/voices_paul.npz', **{v: np.fromfile(f'{K}/voices/{v}.bin', dtype=np.float32).reshape(-1, 1, 256) for v, _, _ in voices.values()})
kok = Kokoro(f'{K}/model/model.onnx', f'{K}/voices_paul.npz')
lines = json.load(open(LINES))
for vid, (vname, sp_happy, sp_angry) in voices.items():
    clips, total = {}, 0
    if MERGE:
        try: clips = json.loads(re.search(r'window\.PAUL_CLIPS = (\{.*\});', open(f'{OUT}/voice-{vid}.js').read(), re.S).group(1))
        except Exception as e: print('no clips to merge:', e)
    for item in lines:
        c = clean(item['t']); k = key(c)
        if k in clips: continue
        audio, sr = kok.create(c, voice=vname, speed=sp_angry if item['angry'] else sp_happy, lang=LANG)
        audio = np.concatenate([audio, np.zeros(int(sr * .05), dtype=audio.dtype)])
        wav = io.BytesIO(); sf.write(wav, audio, sr, format='WAV')
        mp3 = subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 'wav', '-i', 'pipe:0', '-ac', '1', '-ar', '24000', '-codec:a', 'libmp3lame', '-b:a', '48k', '-f', 'mp3', 'pipe:1'], input=wav.getvalue(), capture_output=True, check=True).stdout
        clips[k] = 'data:audio/mpeg;base64,' + base64.b64encode(mp3).decode(); total += len(mp3)
    js = '/* Paul voice: Kokoro-82M (Apache-2.0), voice %s (British English). Generated clips keyed by voiceKey(text). */\n' % vname
    js += 'window.PAUL_CLIPS = %s;\n' % json.dumps(clips, separators=(',', ':'))
    open(f'{OUT}/voice-{vid}.js', 'w').write(js)
    print(vid, len(clips), 'clips', round(total / 1024), 'KB mp3,', round(len(js) / 1024), 'KB js')
