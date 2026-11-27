#!/usr/bin/env bash
# Rebuild the default fork branch from upstream dev, then merge every
# feature branch listed in .wackearl/image-branches. Fork-only files
# (docs, image workflows, and this helper) are preserved from the
# previous default branch and are never added to the upstream-tracking
# `dev` branch.
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"

UPSTREAM_REMOTE="${UPSTREAM_REMOTE:-origin}"
FORK_REMOTE="${FORK_REMOTE:-wackearl}"
BASE_REF="${BASE_REF:-dev}"
IMAGE_BRANCH="${IMAGE_BRANCH:-main}"
LEGACY_IMAGE_BRANCH="${LEGACY_IMAGE_BRANCH:-wackearl/image}"
LIST_FILE="${LIST_FILE:-.wackearl/image-branches}"
PUSH="${PUSH:-0}"

PRESERVE_PATHS=(
  .wackearl
  .github/workflows/docker-publish-fork.yml
  .github/workflows/ghcr-make-public.yml
  README.md
  CONTRIBUTING.md
  AGENTS.md
  .github/workflows/test.yml
)

if [[ -n "$(git status --porcelain)" ]]; then
  echo "Working tree is dirty. Commit or stash changes first." >&2
  exit 1
fi

git fetch "$UPSTREAM_REMOTE" "$BASE_REF"
git fetch "$FORK_REMOTE"

# Keep fork-only files from the current default/image branch when rebuilding.
TMP="$(mktemp -d)"
cleanup() { rm -rf "$TMP"; }
trap cleanup EXIT

copy_preserved() {
  local src_ref="$1"
  local dest="$2"
  local path
  for path in "${PRESERVE_PATHS[@]}"; do
    if git cat-file -e "$src_ref:$path" 2>/dev/null; then
      mkdir -p "$dest/$(dirname "$path")"
      git checkout "$src_ref" -- "$path"
      mkdir -p "$dest/$(dirname "$path")"
      if [[ -d "$path" ]]; then
        rm -rf "$dest/$path"
        cp -a "$path" "$dest/$path"
      else
        mkdir -p "$dest/$(dirname "$path")"
        cp -a "$path" "$dest/$path"
      fi
    fi
  done
}

SOURCE_REF=""
if git show-ref --verify --quiet "refs/heads/$IMAGE_BRANCH"; then
  SOURCE_REF="$IMAGE_BRANCH"
elif git show-ref --verify --quiet "refs/remotes/$FORK_REMOTE/$IMAGE_BRANCH"; then
  SOURCE_REF="$FORK_REMOTE/$IMAGE_BRANCH"
elif git show-ref --verify --quiet "refs/heads/$LEGACY_IMAGE_BRANCH"; then
  SOURCE_REF="$LEGACY_IMAGE_BRANCH"
fi

if [[ -n "$SOURCE_REF" ]]; then
  git checkout "$SOURCE_REF"
  copy_preserved "$SOURCE_REF" "$TMP"
fi

# Keep a clean upstream mirror on the fork's dev branch.
if git show-ref --verify --quiet "refs/heads/$BASE_REF"; then
  git checkout "$BASE_REF"
  git merge --ff-only "$UPSTREAM_REMOTE/$BASE_REF"
else
  git checkout -B "$BASE_REF" "$UPSTREAM_REMOTE/$BASE_REF"
fi

git checkout -B "$IMAGE_BRANCH" "$UPSTREAM_REMOTE/$BASE_REF"

# Restore preserved fork-only files.
for path in "${PRESERVE_PATHS[@]}"; do
  if [[ -e "$TMP/$path" ]]; then
    mkdir -p "$(dirname "$path")"
    rm -rf "$path"
    cp -a "$TMP/$path" "$path"
  fi
done

if [[ -n "$(git status --porcelain)" ]]; then
  git add "${PRESERVE_PATHS[@]}" 2>/dev/null || true
  git add -A -- .wackearl .github/workflows/docker-publish-fork.yml .github/workflows/ghcr-make-public.yml .github/workflows/test.yml README.md CONTRIBUTING.md AGENTS.md
  git commit -m "Chore: restore openhomepage fork docs and image publish helpers"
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

# Keep the legacy image branch name pointing at the same commit.
if [[ -n "$LEGACY_IMAGE_BRANCH" && "$LEGACY_IMAGE_BRANCH" != "$IMAGE_BRANCH" ]]; then
  git branch -f "$LEGACY_IMAGE_BRANCH" "$IMAGE_BRANCH"
fi

echo "Image branch $IMAGE_BRANCH now includes:"
sed -n 's/^[[:space:]]*//; /^$/d; /^#/d; p' "$LIST_FILE"

if [[ "$PUSH" == "1" ]]; then
  git push -u "$FORK_REMOTE" "$BASE_REF"
  git push -u "$FORK_REMOTE" "$IMAGE_BRANCH"
  if [[ -n "$LEGACY_IMAGE_BRANCH" && "$LEGACY_IMAGE_BRANCH" != "$IMAGE_BRANCH" ]]; then
    git push -u "$FORK_REMOTE" "$LEGACY_IMAGE_BRANCH"
  fi
fi
