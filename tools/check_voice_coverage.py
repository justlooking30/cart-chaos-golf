"""Lists spoken-line candidates in js/*.js that have no recorded clip in voices/*.js.
Usage: python3 -I tools/check_voice_coverage.py [JS_DIR] [VOICES_DIR] [TABLES_JSON] [--strict]   (--strict: exit 1 if any line has no clip)
TABLES_JSON comes from `node tools/dump_voice_tables.js <repo> out.json` (evaluates the game's line tables in a headless page).
Candidates: literals inside speech calls (static scan) plus every string in those tables.
Keys are computed exactly as build_voices.py / js/audio.js speak() do (clean() + FNV-1a voiceKey)."""
import sys, re, json, os, glob
EMOJI = re.compile('[\U0001F000-\U0001FFFF☀-➿️]')
def clean(t):
    t = EMOJI.sub('', t).replace('...', ', ')
    t = re.sub(r'\b([A-Z]{2,})\b', lambda m: m.group(1) if m.group(1) == 'I' else m.group(1).lower(), t)
    return re.sub(r'\s+', ' ', t).strip()
def key(t):
    h = 0x811c9dc5
    b = t.encode('utf-16-le')
    for i in range(0, len(b), 2):
        h ^= b[i] | (b[i + 1] << 8); h = (h * 0x01000193) & 0xffffffff
    return format(h, '08x')
LIT = re.compile(r"""'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`""")
def unesc(s):
    return re.sub(r'\\(.)', lambda m: {'n': ' ', 't': ' '}.get(m.group(1), m.group(1)), s)
CALL = re.compile(r'\b(say|huSay|paulSay|roPaulSay|speak|speakPaul|startEncounter|fishCoachSay)\(')
def call_args(line, start):
    """The text of the call's argument list: from the '(' after the name to its matching ')' (string-aware, so a caption passed to a later showMsg() is not included)."""
    i = line.index('(', start); depth = 0; q = None; j = i
    while j < len(line):
        ch = line[j]
        if q:
            if ch == '\\': j += 1
            elif ch == q: q = None
        elif ch in '\'"`': q = ch
        elif ch == '(': depth += 1
        elif ch == ')':
            depth -= 1
            if depth == 0: return line[i + 1:j]
        j += 1
    return line[i + 1:]
def literals(seg):
    for m in LIT.finditer(seg):
        s = m.group(1) if m.group(1) is not None else m.group(2) if m.group(2) is not None else m.group(3)
        if m.group(3) is not None and '${' in s: yield None, seg; continue
        yield unesc(s), None
def speechlike(s):
    # a spoken line has a space or ends a sentence; bare identifiers ('drive', 'order', 'landPaul'...) are arguments, not speech
    return len(s) >= 4 and bool(re.search(r'[A-Za-z]{3}', s)) and (' ' in s or re.search(r'[.!?]$', s))
def candidates(jsdir):
    """Literals written inside a speech call (say(...), paulSay(...), startEncounter(type, line) ...). Drink lines and the line tables come from the dump (table_lines)."""
    out = {}
    for f in sorted(glob.glob(os.path.join(jsdir, '*.js'))):
        for n, line in enumerate(open(f, encoding='utf8'), 1):
            if line.lstrip().startswith('//') or 'function say' in line or 'function speak' in line: continue
            for m in re.finditer(r"famSwap\([^,]+,\s*'line',\s*(?:'((?:[^'\\\\]|\\\\.)*)'|\"((?:[^\"\\\\]|\\\\.)*)\")", line):  # Family mode's swapped-in drink line
                out.setdefault(unesc(m.group(1) or m.group(2)), f'{os.path.basename(f)}:{n}')
            for m in CALL.finditer(line):
                if '(' not in line[m.end() - 1:]: continue
                for s, t in literals(call_args(line, m.start())):
                    if s is None: print('TEMPLATE in speech call, enumerate by hand:', f, n, t[:120].strip()); continue
                    if speechlike(s): out.setdefault(s, f'{os.path.basename(f)}:{n}')
    return out
def table_lines(path):
    """Strings of the line tables dumped by tools/dump_voice_tables.js -> {text: 'paul'|'daisy'}."""
    d = json.load(open(path)); out = {}
    def walk(v, who, name):
        if isinstance(v, str): out.setdefault(v, (who, name))
        elif isinstance(v, list): [walk(x, who, name) for x in v]
        elif isinstance(v, dict):
            for k, x in v.items():
                w = 'paul' if (name == 'PAUL_LINES' or name == 'PAUL_RIDE' or 'paul' in k.lower() or (name == 'RO_LINES' and k in ('flee', 'wham', 'thanks', 'hid'))) else who
                if name in ('DRINK_POOL', 'CIGARS') or k == 'line':
                    if k == 'line': walk(x, w, name)
                    elif isinstance(x, (list, dict)): walk(x, w, name)
                else: walk(x, w, name + '.' + k if name.count('.') == 0 else name)
    for n, v in d.items():
        if isinstance(v, str): continue
        if n in ('FOOTLONG', 'FAMILY_FOOTLONG'): walk([v['line']], 'daisy', n)
        elif n in ('DRINK_POOL', 'CIGARS'): walk([x['line'] for x in v], 'daisy', n)
        else: walk(v, 'paul' if n in ('PAUL_LINES', 'PAUL_RIDE') else 'daisy', n)
    return out
def clips(vdir):
    ks = {}
    for f in glob.glob(os.path.join(vdir, 'voice-*.js')):
        ks[os.path.basename(f)] = set(re.findall(r'"([0-9a-f]{8})":"data:', open(f, encoding='utf8').read()))
    return ks
if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('--')]
    jsdir, vdir, tables = (a + ['js', 'voices', ''][len(a):])[:3]
    ks = clips(vdir); cands = {s: (w, 'static') for s, w in candidates(jsdir).items()}
    if tables:
        for s, (who, name) in table_lines(tables).items(): cands[s] = (who, name)
    miss = {}
    for s, (who, name) in cands.items():
        if not clean(s): continue
        k = key(clean(s))
        daisy_ok = all(k in ks.get('voice-%s.js' % v, ()) for v in ('heart', 'nicole'))
        paul_ok = k in ks.get('voice-paul.js', ())
        if not (paul_ok if who == 'paul' else daisy_ok or paul_ok): miss[s] = (who, name)
    print(f'{len(cands)} candidate lines, {len(miss)} without a clip')
    for s, (who, name) in miss.items(): print(f'{who}\t{name}\t{s}')
    if '--strict' in sys.argv and miss: sys.exit(1)
