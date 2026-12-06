#!/usr/bin/env bash
# Run in the SDK container from pdf-engine.yml to build the vendored package.
set -euo pipefail

[[ -f /.dockerenv ]] || { echo 'Use the pinned SDK container; no host installation is supported' >&2; exit 1; }
[[ -d /out && ! -L /out ]] || { echo '/out must be a new mounted output directory' >&2; exit 1; }
[[ -z "$(find /out -mindepth 1 -maxdepth 1 -print -quit)" ]] || { echo 'Refusing to overwrite existing output' >&2; exit 1; }
patch_commit=df84af25dc1942490e1d1c899a07619152a46148
work="$(mktemp -d /tmp/spaf-qpdf.XXXXXXXX)"
trap 'rm -rf "$work"' EXIT
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y --no-install-recommends ca-certificates curl cmake make patch python3

fetch() { curl --fail --location --silent --show-error --max-time 180 "$1" -o "$2"; }
unpack() { mkdir "$2"; tar -xzf "$1" --strip-components=1 -C "$2"; }
fetch https://github.com/qpdf/qpdf/releases/download/v12.4.2/qpdf-12.4.2.tar.gz "$work/qpdf.tar.gz"
fetch https://github.com/madler/zlib/archive/refs/tags/v1.3.2.tar.gz "$work/zlib.tar.gz"
fetch "https://github.com/madler/zlib/commit/$patch_commit.patch" "$work/zlib.patch"
fetch https://storage.googleapis.com/webassembly/emscripten-ports/jpegsrc.v9f.tar.gz "$work/jpeg.tar.gz"
unpack "$work/qpdf.tar.gz" "$work/qpdf"
unpack "$work/zlib.tar.gz" "$work/zlib"
unpack "$work/jpeg.tar.gz" "$work/jpeg"
patch --directory="$work/zlib" --strip=1 --fuzz=0 --dry-run < "$work/zlib.patch"
patch --directory="$work/zlib" --strip=1 --fuzz=0 < "$work/zlib.patch"

# Compile the patched zlib for qpdf.
(
  cd "$work/zlib"
  export CFLAGS='-O2 -fwasm-exceptions'
  emconfigure ./configure --static
  emmake make -j2 libz.a
)
embuilder build libjpeg
sysroot="$(em-config CACHE)/sysroot"
libdir="$sysroot/lib/wasm32-emscripten"
link_flags="-O2 -fwasm-exceptions -sDYNAMIC_EXECUTION=0 -sMODULARIZE=1 -sEXPORT_NAME=createQpdfCore -sENVIRONMENT=web,worker -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=33554432 -sMAXIMUM_MEMORY=536870912 -sSTACK_SIZE=2097152 -sINVOKE_RUN=0 -sEXIT_RUNTIME=0 -sFORCE_FILESYSTEM=1 -sINCOMING_MODULE_JS_API=wasmBinary,locateFile,print,printErr,thisProgram -sEXPORTED_RUNTIME_METHODS=FS,callMain"
emcmake cmake -S "$work/qpdf" -B "$work/build" \
  -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DBUILD_STATIC_LIBS=ON \
  -DBUILD_DOC=OFF -DINSTALL_EXAMPLES=OFF -DINSTALL_PKGCONFIG=OFF -DINSTALL_CMAKE_PACKAGE=OFF \
  -DUSE_IMPLICIT_CRYPTO=OFF -DREQUIRE_CRYPTO_NATIVE=ON -DPKG_CONFIG_EXECUTABLE=/usr/bin/false \
  -DZLIB_H_PATH="$work/zlib" -DZLIB_LIB_PATH="$work/zlib/libz.a" \
  -DLIBJPEG_H_PATH="$sysroot/include" -DLIBJPEG_LIB_PATH="$libdir/libjpeg.a" \
  '-DCMAKE_C_FLAGS=-O2 -fwasm-exceptions' '-DCMAKE_CXX_FLAGS=-O2 -fwasm-exceptions' \
  "-DCMAKE_EXE_LINKER_FLAGS=$link_flags"
cmake --build "$work/build" --target qpdf -j2

pkg="$work/package"
mkdir -p "$pkg/LICENSES"
cp "$work/build/qpdf/qpdf.js" "$pkg/qpdf-core.js"
cp "$work/build/qpdf/qpdf.wasm" "$pkg/qpdf-core.wasm"
cp "$work/qpdf/LICENSE.txt" "$pkg/LICENSES/QPDF-LICENSE.txt"
cp "$work/qpdf/NOTICE.md" "$pkg/LICENSES/QPDF-NOTICE.md"
cp "$work/zlib/LICENSE" "$pkg/LICENSES/zlib-LICENSE.txt"
cp "$work/jpeg/README" "$pkg/LICENSES/libjpeg-README.txt"
cp /emsdk/upstream/emscripten/LICENSE "$pkg/LICENSES/Emscripten-LICENSE.txt"
printf 'qpdf 12.4.2: Apache-2.0; zlib: Zlib; IJG libjpeg 9f and Emscripten notices in LICENSES/\n' > "$pkg/LICENSE"
cat > "$pkg/package.json" <<'JSON'
{
  "name": "@spaf/qpdf-engine",
  "version": "12.4.2-spaf.1",
  "type": "module",
  "license": "SEE LICENSE IN LICENSE",
  "exports": {
    "./qpdf-core.wasm": "./qpdf-core.wasm"
  }
}
JSON
tar -czf /out/spaf-qpdf-engine.tgz -C "$work" package
