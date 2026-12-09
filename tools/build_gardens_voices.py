"""Records the three sisters' lines for the Putting Gardens (tools/gardens_lines.json, written by tools/dump_gardens_lines.js) with Kokoro-82M (Apache-2.0)
into voices/voice-flogarden.js (Flo, af_bella), voices/voice-pippa.js (Pippa, af_sky) and voices/voice-willow.js (Willow, bf_emma). Each file is window.DAISY_CLIPS[<pack>], keyed by
voiceKey(clean(text)) exactly as speak() in js/audio.js, and is loaded only when the gardens open.
Run: cd <kokoro dir> && ./venv/bin/python -I <repo>/tools/build_gardens_voices.py <kokoro dir> <repo>/tools/gardens_lines.json <repo>/voices"""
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
for pack, spec in json.load(open(LINES)).items():
    V = spec['voice']
    np.savez(f'{K}/voices_{pack}.npz', **{V: np.fromfile(f'{K}/voices/{V}.bin', dtype=np.float32).reshape(-1, 1, 256)})
    kok = Kokoro(f'{K}/model/model.onnx', f'{K}/voices_{pack}.npz')
    clips, total = {}, 0
    for text in spec['lines']:
        c = clean(text); k = key(c)
        if k in clips: continue
        audio, sr = kok.create(c, voice=V, speed=spec['speed'], lang='en-gb' if V.startswith('b') else 'en-us')
        audio = np.concatenate([audio, np.zeros(int(sr * .05), dtype=audio.dtype)])
        wav = io.BytesIO(); sf.write(wav, audio, sr, format='WAV')
        mp3 = subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 'wav', '-i', 'pipe:0', '-ac', '1', '-ar', '24000', '-codec:a', 'libmp3lame', '-b:a', '32k', '-f', 'mp3', 'pipe:1'], input=wav.getvalue(), capture_output=True, check=True).stdout
        clips[k] = 'data:audio/mpeg;base64,' + base64.b64encode(mp3).decode(); total += len(mp3)
    js = '/* %s voice for the Putting Gardens: Kokoro-82M (Apache-2.0), voice %s. Generated clips keyed by voiceKey(text). */\n' % (spec['name'], V)
    js += 'window.DAISY_CLIPS = window.DAISY_CLIPS || {};\nwindow.DAISY_CLIPS["%s"] = %s;\n' % (pack, json.dumps(clips, separators=(',', ':')))
    open(f'{OUT}/voice-{pack}.js', 'w').write(js)
    print(pack, len(clips), 'clips', round(total / 1024), 'KB mp3,', round(len(js) / 1024), 'KB js')
