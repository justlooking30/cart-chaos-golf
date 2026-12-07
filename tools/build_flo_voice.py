"""Records Flo's lines (tools/flo_lines.json) with Kokoro-82M (Apache-2.0) into voices/voice-flo.js (window.DAISY_CLIPS.flo, keyed by voiceKey(clean(text)) exactly as speak() in js/audio.js).
Flo is Daisy's sister on the secret island: a different female voice from Daisy's (af_heart / af_nicole), a little slower and warmer.
Run: cd <kokoro dir> && ./venv/bin/python -I <repo>/tools/build_flo_voice.py <kokoro dir> <repo>/tools/flo_lines.json <repo>/voices"""
import sys, json, re, base64, subprocess, io, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
K, LINES, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
EMOJI = re.compile('[\U0001F000-\U0001FFFF☀-➿️]')
def clean(t):  # must match speak() in js/audio.js
    t = EMOJI.sub('', t).replace('...', ', ')
    t = re.sub(r'\b([A-Z]{2,})\b', lambda m: m.group(1) if m.group(1) == 'I' else m.group(1).lower(), t)
    return re.sub(r'\s+', ' ', t).strip()
def key(t):  # FNV-1a over UTF-16 code units, same as voiceKey() in js/audio.js
    h = 0x811c9dc5
    b = t.encode('utf-16-le')
    for i in range(0, len(b), 2):
        h ^= b[i] | (b[i + 1] << 8); h = (h * 0x01000193) & 0xffffffff
    return format(h, '08x')
VOICE, CALM, FIRM = 'af_bella', 0.98, 1.08  # (kokoro voice, calm speed, "firm but friendly" speed for the not-so-fast lines)
np.savez(f'{K}/voices_flo.npz', **{VOICE: np.fromfile(f'{K}/voices/{VOICE}.bin', dtype=np.float32).reshape(-1, 1, 256)})
kok = Kokoro(f'{K}/model/model.onnx', f'{K}/voices_flo.npz')
clips, total = {}, 0
for item in json.load(open(LINES)):
    c = clean(item['t']); k = key(c)
    if k in clips: continue
    audio, sr = kok.create(c, voice=VOICE, speed=FIRM if item['angry'] else CALM, lang='en-us')
    audio = np.concatenate([audio, np.zeros(int(sr * .05), dtype=audio.dtype)])
    wav = io.BytesIO(); sf.write(wav, audio, sr, format='WAV')
    mp3 = subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 'wav', '-i', 'pipe:0', '-ac', '1', '-ar', '24000', '-codec:a', 'libmp3lame', '-b:a', '48k', '-f', 'mp3', 'pipe:1'], input=wav.getvalue(), capture_output=True, check=True).stdout
    clips[k] = 'data:audio/mpeg;base64,' + base64.b64encode(mp3).decode(); total += len(mp3)
js = '/* Flo voice: Kokoro-82M (Apache-2.0), voice %s. Generated clips keyed by voiceKey(text). */\n' % VOICE
js += 'window.DAISY_CLIPS = window.DAISY_CLIPS || {};\nwindow.DAISY_CLIPS["flo"] = %s;\n' % json.dumps(clips, separators=(',', ':'))
open(f'{OUT}/voice-flo.js', 'w').write(js)
print('flo', len(clips), 'clips', round(total / 1024), 'KB mp3,', round(len(js) / 1024), 'KB js')
