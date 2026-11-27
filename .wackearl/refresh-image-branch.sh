#!/usr/bin/env bash
# Rebuild the fork-only image branch from upstream dev, then merge every
# feature branch listed in .wackearl/image-branches. Fork-only workflow
# files and this helper stay on wackearl/image and are never added to
# the upstream PR branches.
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"

UPSTREAM_REMOTE="${UPSTREAM_REMOTE:-origin}"
FORK_REMOTE="${FORK_REMOTE:-wackearl}"
BASE_REF="${BASE_REF:-dev}"
IMAGE_BRANCH="${IMAGE_BRANCH:-wackearl/image}"
LIST_FILE="${LIST_FILE:-.wackearl/image-branches}"
PUSH="${PUSH:-0}"

if [[ -n "$(git status --porcelain)" ]]; then
  echo "Working tree is dirty. Commit or stash changes first." >&2
  exit 1
fi

git fetch "$UPSTREAM_REMOTE" "$BASE_REF"
git fetch "$FORK_REMOTE"

# Keep fork-only files from the current image branch when rebuilding.
TMP="$(mktemp -d)"
cleanup() { rm -rf "$TMP"; }
trap cleanup EXIT

preserve_from_image() {
  local src_ref="$1"
  if git cat-file -e "$src_ref:.wackearl/image-branches" 2>/dev/null; then
    git checkout "$src_ref" -- .wackearl .github/workflows/docker-publish-fork.yml .github/workflows/ghcr-make-public.yml 2>/dev/null || \
      git checkout "$src_ref" -- .wackearl .github/workflows/docker-publish-fork.yml
  fi
}

if git show-ref --verify --quiet "refs/heads/$IMAGE_BRANCH"; then
  git checkout "$IMAGE_BRANCH"
  if [[ -d .wackearl ]]; then
    mkdir -p "$TMP/.wackearl" "$TMP/.github/workflows"
    cp -a .wackearl/. "$TMP/.wackearl/"
    cp -a .github/workflows/docker-publish-fork.yml "$TMP/.github/workflows/" 2>/dev/null || true
    cp -a .github/workflows/ghcr-make-public.yml "$TMP/.github/workflows/" 2>/dev/null || true
  fi
fi

git checkout -B "$IMAGE_BRANCH" "$UPSTREAM_REMOTE/$BASE_REF"

mkdir -p .wackearl .github/workflows
if [[ -d "$TMP/.wackearl" ]]; then
  cp -a "$TMP/.wackearl/." .wackearl/
fi
if [[ -f "$TMP/.github/workflows/docker-publish-fork.yml" ]]; then
  cp -a "$TMP/.github/workflows/docker-publish-fork.yml" .github/workflows/
fi
if [[ -f "$TMP/.github/workflows/ghcr-make-public.yml" ]]; then
  cp -a "$TMP/.github/workflows/ghcr-make-public.yml" .github/workflows/
fi

if [[ -n "$(git status --porcelain)" ]]; then
  git add .wackearl .github/workflows/docker-publish-fork.yml .github/workflows/ghcr-make-public.yml 2>/dev/null || true
  git add .wackearl .github/workflows
  git commit -m "Chore: add fork-only image publish helpers"
fi

if [[ ! -f "$LIST_FILE" ]]; then
  echo "Missing $LIST_FILE" >&2
  exit 1
fi

while IFS= read -r raw || [[ -n "$raw" ]]; do
  branch="${raw%%#*}"
  branch="$(echo "$branch" | tr -d '[:space:]')"
  [[ -z "$branch" ]] && continue
  ref=""
  if git show-ref --verify --quiet "refs/heads/$branch"; then
    ref="$branch"
  elif git show-ref --verify --quiet "refs/remotes/$FORK_REMOTE/$branch"; then
    ref="$FORK_REMOTE/$branch"
  else
    echo "Cannot find branch $branch locally or on $FORK_REMOTE" >&2
    exit 1
  fi
  echo "Merging $ref into $IMAGE_BRANCH"
  git merge --no-ff --no-edit -m "Merge $branch into $IMAGE_BRANCH" "$ref"
done < "$LIST_FILE"

echo "Image branch $IMAGE_BRANCH now includes:"
sed -n 's/^[[:space:]]*//; /^$/d; /^#/d; p' "$LIST_FILE"

if [[ "$PUSH" == "1" ]]; then
  git push -u "$FORK_REMOTE" "$IMAGE_BRANCH"
fi
