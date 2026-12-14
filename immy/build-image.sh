#!/usr/bin/env bash
# Builds Immy's Immich server image on this machine, tagged with Immich's version plus ours:
#   immy/build-image.sh 1   ->  immy-immich-server:v3.4.1-immy.1
# Uncommitted changes get "-dirty" on the tag, so such a build is never mistaken for a release.
set -euo pipefail

if [[ $# -ne 1 || ! $1 =~ ^[0-9]+$ ]]; then
  echo "usage: $0 <our build number, e.g. 1>" >&2
  exit 2
fi

root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"

immich_version=$(node -p "require('./server/package.json').version")
tag="v${immich_version}-immy.$1"
[[ -n $(git status --porcelain) ]] && tag="${tag}-dirty"
image="immy-immich-server:${tag}"

docker build \
  --file server/Dockerfile \
  --build-arg BUILD_ID="immy.$1" \
  --build-arg BUILD_IMAGE="$tag" \
  --build-arg BUILD_SOURCE_REF="$(git rev-parse --abbrev-ref HEAD)" \
  --build-arg BUILD_SOURCE_COMMIT="$(git rev-parse HEAD)" \
  --tag "$image" \
  .

echo "Built $image"
