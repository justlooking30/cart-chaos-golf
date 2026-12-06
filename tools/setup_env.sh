#!/bin/bash
# Cart Chaos Golf tooling: Blender + MakeHuman (MPFB) + CC0/CC-BY asset packs, Kokoro TTS, three r128 for tests.
set -u
export DEBIAN_FRONTEND=noninteractive
B="${CCG_BLENDER_USER:-/root/.config/blender/4.0}"
O="${CCG_OPT:-/opt/ccg}"
mkdir -p "$B/scripts/addons" "$B/mpfb/data" "$O/kokoro/model" "$O/kokoro/voices"
apt-get update -qq || true
apt-get install -y -qq blender python3-numpy ffmpeg >/dev/null || true
if [ ! -d "$B/scripts/addons/mpfb" ]; then
  git clone -q --depth 1 --branch v2.0-b1 https://github.com/makehumancommunity/mpfb2 "$O/mpfb2" \
    && cp -r "$O/mpfb2/src/mpfb" "$B/scripts/addons/mpfb" || true
fi
F=https://files.makehumancommunity.org/asset_packs
for p in makehuman_system_assets/makehuman_system_assets_cc0 shirts01/shirts01_cc0 shirts03/shirts03_ccby \
         skirts02/skirts02_cc-by hats03/hats03_cc-by glasses02/glasses02_ccby shoes02/shoes02_ccby pants03/pants03_ccby; do
  n=$(basename "$p")
  [ -f "$B/mpfb/data/.got_$n" ] && continue
  curl -sfL --max-time 900 -o "$O/pack.zip" "$F/$p.zip" || continue
  python3 -I -c 'import sys,zipfile
z=zipfile.ZipFile(sys.argv[1])
assert not [n for n in z.namelist() if n.startswith("/") or ".." in n.split("/")]
z.extractall(sys.argv[2])' "$O/pack.zip" "$B/mpfb/data" && touch "$B/mpfb/data/.got_$n"
  rm -f "$O/pack.zip"
done
if [ ! -x "$O/kokoro/venv/bin/python" ]; then
  python3 -m venv "$O/kokoro/venv" && "$O/kokoro/venv/bin/pip" install -q kokoro-onnx soundfile || true
fi
K=https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main
[ -s "$O/kokoro/model/model.onnx" ] || curl -sfL -o "$O/kokoro/model/model.onnx" "$K/onnx/model.onnx" || true
for v in af_heart af_bella af_nicole bf_emma af_sky am_michael am_adam; do
  [ -s "$O/kokoro/voices/$v.bin" ] || curl -sfL -o "$O/kokoro/voices/$v.bin" "$K/voices/$v.bin" || true
done
if [ ! -f "$O/three128/package/build/three.min.js" ]; then
  mkdir -p "$O/three128" && (cd "$O/three128" && npm pack -s three@0.128.0 >/dev/null && tar xzf three-0.128.0.tgz) || true
fi
exit 0
