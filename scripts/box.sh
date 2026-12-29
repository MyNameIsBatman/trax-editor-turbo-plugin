#!/usr/bin/env bash
# Runs a command on a copy of this folder inside the build container, which has .NET 11 and the
# hotel's own server assemblies (volume trax-dev-host). With `--out <path>` that path is copied back.
#   scripts/box.sh npm test
#   scripts/box.sh --out dist npm run package
set -euo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/.."
root="$(pwd -W 2>/dev/null || pwd)"
out=""
if [ "${1:-}" = "--out" ]; then out="$2"; shift 2; fi

if [ -z "$(docker ps -q -f name='^trax-dev-box$')" ]; then
    docker rm -f trax-dev-box >/dev/null 2>&1 || true
    docker run -d --name trax-dev-box \
        -v "$root:/src" \
        -v "$root/../nitro-next/packages/client-module-sdk:/work/nitro-next/packages/client-module-sdk:ro" \
        -v trax-dev-host:/host:ro \
        -v trax-dev-work:/work \
        -v turbo-dev-nuget:/root/.nuget/packages \
        -e TurboBin=/host -e PATH=/work/node/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin -e DOTNET_CLI_TELEMETRY_OPTOUT=1 -e DOTNET_NOLOGO=1 \
        turbo-dev-tools sleep infinity >/dev/null
fi

docker exec trax-dev-box sh -c 'mkdir -p /work/trax-editor && rsync -a --delete --exclude node_modules --exclude bin --exclude obj --exclude dist --exclude package-lock.json /src/ /work/trax-editor/'
code=0
docker exec -w /work/trax-editor trax-dev-box "$@" || code=$?
if [ -n "$out" ] && [ "$code" -eq 0 ]; then
    docker exec trax-dev-box sh -c 'mkdir -p "/src/$1" && rsync -a --delete "/work/trax-editor/$1/" "/src/$1/"' sh "$out"
fi
exit "$code"
