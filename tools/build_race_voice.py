"""Records the Cart Race banter (tools/race_lines.json) with Kokoro-82M (Apache-2.0) into voices/voice-race.js (window.RACE_CLIPS = {paul: {...}, flo: {...}}, keyed by voiceKey(clean(text)) exactly as raceSay() in js/race.js).
Paul uses his usual voice (bm_george, British English, calm); Flo uses af_bella, a little brighter and quicker than on the island since she is racing.
Run: <venv>/bin/python -I tools/build_race_voice.py <model.onnx> <voices.bin (kokoro-onnx voices-v1.0.bin)> tools/race_lines.json voices
(kokoro-onnx: https://github.com/thewh1teagle/kokoro-onnx, model files from its releases; they are Kokoro-82M v1.0 and carry the same voices as the ones used for Daisy, Paul and Flo.)"""
import sys, json, re, base64, subprocess, io, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
MODEL, VOICES, LINES, OUT = sys.argv[1:5]
EMOJI = re.compile('[\U0001F000-\U0001FFFF☀-➿️]')
def clean(t):  # must match raceSay() in js/race.js (and speakPaul() in js/paul.js)
    t = EMOJI.sub('', t).replace('...', ', ')
    t = re.sub(r'\b([A-Z]{2,})\b', lambda m: m.group(1) if m.group(1) == 'I' else m.group(1).lower(), t)
    return re.sub(r'\s+', ' ', t).strip()
def key(t):  # FNV-1a over UTF-16 code units, same as voiceKey() in js/audio.js
    h = 0x811c9dc5
    b = t.encode('utf-16-le')
    for i in range(0, len(b), 2):
        h ^= b[i] | (b[i + 1] << 8); h = (h * 0x01000193) & 0xffffffff
    return format(h, '08x')
VOICE = {'paul': ('bm_george', 'en-gb', 0.99), 'flo': ('af_bella', 'en-us', 1.07)}  # (kokoro voice, language, speed)
kok = Kokoro(MODEL, VOICES)
clips = {'paul': {}, 'flo': {}}; total = 0
for item in json.load(open(LINES)):
    who = item['who']; c = clean(item['t']); k = key(c)
    if k in clips[who]: continue
    vname, lang, sp = VOICE[who]
    audio, sr = kok.create(c, voice=vname, speed=sp, lang=lang)
    audio = np.concatenate([audio, np.zeros(int(sr * .05), dtype=audio.dtype)])
    wav = io.BytesIO(); sf.write(wav, audio, sr, format='WAV')
    mp3 = subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 'wav', '-i', 'pipe:0', '-ac', '1', '-ar', '24000', '-codec:a', 'libmp3lame', '-b:a', '48k', '-f', 'mp3', 'pipe:1'], input=wav.getvalue(), capture_output=True, check=True).stdout
    clips[who][k] = 'data:audio/mpeg;base64,' + base64.b64encode(mp3).decode(); total += len(mp3)
js = '/* Cart Race banter: Kokoro-82M (Apache-2.0), voices bm_george (Paul) and af_bella (Flo). Generated clips keyed by voiceKey(text). */\n'
js += 'window.RACE_CLIPS = %s;\n' % json.dumps(clips, separators=(',', ':'))
open(f'{OUT}/voice-race.js', 'w').write(js)
print({w: len(c) for w, c in clips.items()}, round(total / 1024), 'KB mp3,', round(len(js) / 1024), 'KB js')
