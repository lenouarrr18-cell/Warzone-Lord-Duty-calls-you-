#!/usr/bin/env bash
# Dekizone v1.0 — génère client/assets/soldier.glb (soldat réaliste MakeHuman).
# Outils : Blender 4.2 en module Python (pip bpy), extension MPFB2 (code GPL, données CC0) et les yeux
# du dépôt MakeHuman (CC0). Tout est téléchargé une seule fois dans build/human (non versionné).
# Prérequis : Python 3.11, git, Node (npx gltf-transform).
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
CACHE=${DZ_CACHE:-$ROOT/build/human}
MPFB_REV=3dd4b202ab5c2f1ac47e391d89302e0258ca3803
MH_REV=a8bc2d54ff0ac92e78ff71431b1023eda42bf482
mkdir -p "$CACHE" "$ROOT/build"
if [ ! -d "$CACHE/mpfb2" ]; then
  git clone --filter=blob:none https://github.com/makehumancommunity/mpfb2 "$CACHE/mpfb2"
  git -C "$CACHE/mpfb2" checkout -q "$MPFB_REV"
fi
if [ ! -d "$CACHE/makehuman" ]; then
  git clone --filter=blob:none --sparse https://github.com/makehumancommunity/makehuman "$CACHE/makehuman"
  git -C "$CACHE/makehuman" sparse-checkout set makehuman/data/eyes
  git -C "$CACHE/makehuman" checkout -q "$MH_REV"
fi
if [ ! -x "$CACHE/venv/bin/python" ]; then
  "${PYTHON:-python3.11}" -m venv "$CACHE/venv"
  "$CACHE/venv/bin/pip" install -q bpy==4.2.0
fi
# Blender charge les extensions depuis son dossier utilisateur.
EXT="${BLENDER_USER_EXTENSIONS:-$HOME/.config/blender/4.2/extensions}/user_default"
mkdir -p "$EXT"
ln -sfn "$CACHE/mpfb2/src/mpfb" "$EXT/mpfb"
# Version complète (Élevé/Ultra) puis version allégée (Bas/Moyen, mobiles) : moins de triangles, textures 1024².
MH_DATA="$CACHE/makehuman/makehuman/data" "$CACHE/venv/bin/python" "$ROOT/tools/blender/human_soldier.py" -- "$ROOT/build/soldier.glb"
MH_DATA="$CACHE/makehuman/makehuman/data" DZ_TEX=1024 DZ_RATIO=0.14 DZ_LITE=1 "$CACHE/venv/bin/python" "$ROOT/tools/blender/human_soldier.py" -- "$ROOT/build/soldier_lite.glb"
for f in soldier soldier_lite; do
  npx gltf-transform meshopt "$ROOT/build/$f.glb" "$ROOT/client/assets/$f.glb"
done
ls -l "$ROOT"/client/assets/soldier*.glb
