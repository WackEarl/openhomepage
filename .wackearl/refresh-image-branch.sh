#!/usr/bin/env bash
# Sync the fork with upstream dev. Pull-request only: this script never pushes
# main, dev, or wackearl/image. Everything goes through sync branches and PRs.
#
# Default flow:
#   1. Fetch upstream and the fork remote
#   2. Fast-forward the local `dev` mirror to upstream/dev (local only)
#   3. Create sync/upstream-<version> from the fork's main and merge upstream/dev
#      into it, keeping all fork commits and files
#   4. If package.json conflicts only on the version field, take the upstream version
#   5. On any other conflict, abort the merge and exit (nothing is pushed)
#   6. Merge any still-unmerged branches listed in .wackearl/image-branches
#   7. With PUSH=1, push ONLY the sync branches (sync/upstream-<version> for a PR
#      into main, sync/dev-<version> for a PR into dev when dev is behind).
#      Never force. Merging the PRs is a separate, explicitly approved step.
#
# Environment:
#   UPSTREAM_REMOTE, FORK_REMOTE, BASE_REF, IMAGE_BRANCH, LEGACY_IMAGE_BRANCH,
#   LIST_FILE  — override remotes, branch names, and the feature-branch list
#   SYNC_BRANCH, DEV_SYNC_BRANCH — override the sync branch names
#   PUSH=1     — push the sync branches to the fork remote (never main/dev/image)
#   OPEN_PR=1  — with PUSH=1, also open PRs via gh when gh is installed
#   REBUILD=1  — destructive opt-in: rebuild the sync branch from upstream/dev,
#                restore the fork-only files listed below, and merge
#                image-branches. Fork commits that are not listed are dropped.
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
REBUILD="${REBUILD:-0}"
OPEN_PR="${OPEN_PR:-0}"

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

UPSTREAM_VERSION="$(git show "$UPSTREAM_REMOTE/$BASE_REF:package.json" | python3 -c 'import json,sys; print(json.load(sys.stdin)["version"])')"
SYNC_BRANCH="${SYNC_BRANCH:-sync/upstream-$UPSTREAM_VERSION}"
DEV_SYNC_BRANCH="${DEV_SYNC_BRANCH:-sync/dev-$UPSTREAM_VERSION}"

# Hard rule: main, dev and the image branches are only changed through PRs.
is_protected_branch() {
  case "$1" in
    main|dev|"$BASE_REF"|"$IMAGE_BRANCH"|"$LEGACY_IMAGE_BRANCH"|wackearl/image) return 0 ;;
    *) return 1 ;;
  esac
}
for b in "$SYNC_BRANCH" "$DEV_SYNC_BRANCH"; do
  if is_protected_branch "$b"; then
    echo "Refusing to use protected branch '$b' as a sync branch. Use a sync/* branch and open a PR." >&2
    exit 1
  fi
done

die_merge_conflict() {
  echo "$*" >&2
  if git rev-parse -q --verify MERGE_HEAD >/dev/null; then
    git merge --abort
    echo "Merge aborted. No branches were pushed." >&2
  fi
  exit 1
}

# Resolve a package.json-only conflict by taking the upstream version
# and a 3-way merge of other keys. Fail if any other file is conflicted
# or if both sides changed the same non-version value.
resolve_package_json_version_conflict() {
  local conflicted
  conflicted="$(git diff --name-only --diff-filter=U)"
  if [[ "$conflicted" != "package.json" ]]; then
    echo "Conflicts in files other than package.json:" >&2
    echo "$conflicted" >&2
    return 1
  fi

  if ! command -v python3 >/dev/null 2>&1; then
    echo "python3 is required to resolve a package.json version conflict." >&2
    return 1
  fi

  python3 <<'PY'
import json
import re
import subprocess
import sys

MISSING = object()


class Conflict(Exception):
    def __init__(self, path, ours, theirs):
        self.path = path
        super().__init__(
            "package.json conflict at %s: both sides changed the value"
            % (".".join(path) or "<root>")
        )


def show_stage(stage):
    try:
        raw = subprocess.check_output(
            ["git", "show", f":{stage}:package.json"], text=True
        )
    except subprocess.CalledProcessError:
        return MISSING, None
    return json.loads(raw), raw


def merge_values(base, ours, theirs, path):
    if ours is MISSING and theirs is MISSING:
        return MISSING
    if ours is MISSING:
        if base is MISSING or theirs != base:
            if base is MISSING:
                return theirs
            raise Conflict(path, "deleted", theirs)
        return MISSING
    if theirs is MISSING:
        if base is MISSING or ours != base:
            if base is MISSING:
                return ours
            raise Conflict(path, ours, "deleted")
        return MISSING
    if ours == theirs:
        return ours
    if path == ("version",):
        return theirs
    if isinstance(ours, dict) and isinstance(theirs, dict):
        base_dict = base if isinstance(base, dict) else {}
        return merge_dicts(base_dict, ours, theirs, path)
    if base is not MISSING and ours == base:
        return theirs
    if base is not MISSING and theirs == base:
        return ours
    raise Conflict(path, ours, theirs)


def merge_dicts(base, ours, theirs, path):
    keys = list(ours.keys())
    for key in theirs:
        if key not in ours:
            keys.append(key)
    out = {}
    for key in keys:
        merged = merge_values(
            base[key] if key in base else MISSING,
            ours[key] if key in ours else MISSING,
            theirs[key] if key in theirs else MISSING,
            path + (key,),
        )
        if merged is not MISSING:
            out[key] = merged
    return out


base, _ = show_stage(1)
ours, ours_text = show_stage(2)
theirs, _ = show_stage(3)
if ours is MISSING or theirs is MISSING:
    sys.stderr.write("Could not read both sides of package.json from the index.\n")
    sys.exit(1)
if not isinstance(ours, dict) or not isinstance(theirs, dict):
    sys.stderr.write("package.json root must be an object on both sides.\n")
    sys.exit(1)
if not isinstance(base, dict):
    base = {}

try:
    merged = merge_dicts(base, ours, theirs, ())
except Conflict as exc:
    sys.stderr.write(str(exc) + "\n")
    sys.exit(1)

# Prefer a one-line version substitution when that is the only change,
# so the rest of the file is not rewritten.
ours_with_version = dict(ours)
ours_with_version["version"] = merged.get("version", ours.get("version"))
if ours_with_version == merged and ours_text is not None and "version" in merged:
    updated, count = re.subn(
        r'("version"\s*:\s*")([^"]*)(")',
        r"\g<1>" + merged["version"].replace("\\", r"\\") + r"\3",
        ours_text,
        count=1,
    )
    if count != 1:
        sys.stderr.write("Could not update the root version field in package.json.\n")
        sys.exit(1)
    text = updated
else:
    text = json.dumps(merged, indent=2) + "\n"

try:
    parsed = json.loads(text)
except json.JSONDecodeError as exc:
    sys.stderr.write(f"Resolved package.json is not valid JSON: {exc}\n")
    sys.exit(1)
if parsed.get("version") != theirs.get("version"):
    sys.stderr.write("Resolved package.json did not keep the upstream version.\n")
    sys.exit(1)

with open("package.json", "w", encoding="utf-8") as fh:
    fh.write(text)
PY
}

merge_listed_branches() {
  if [[ ! -f "$LIST_FILE" ]]; then
    echo "Missing $LIST_FILE" >&2
    exit 1
  fi

  while IFS= read -r raw || [[ -n "$raw" ]]; do
    local branch ref
    branch="${raw%%#*}"
    branch="$(echo "$branch" | tr -d '[:space:]')"
    [[ -z "$branch" ]] && continue
    ref=""
    if git show-ref --verify --quiet "refs/remotes/$FORK_REMOTE/$branch"; then
      ref="$FORK_REMOTE/$branch"
    elif git show-ref --verify --quiet "refs/heads/$branch"; then
      ref="$branch"
    else
      echo "Cannot find branch $branch locally or on $FORK_REMOTE" >&2
      exit 1
    fi
    echo "Merging $ref into $IMAGE_BRANCH"
    if ! git merge --no-ff --no-edit -m "Merge $branch into $IMAGE_BRANCH" "$ref"; then
      die_merge_conflict "Conflict while merging $ref into $IMAGE_BRANCH."
    fi
  done < "$LIST_FILE"
}

# Keep a clean upstream mirror on the fork's dev branch.
if git show-ref --verify --quiet "refs/heads/$BASE_REF"; then
  git checkout "$BASE_REF"
  if ! git merge --ff-only "$UPSTREAM_REMOTE/$BASE_REF"; then
    echo "Cannot fast-forward $BASE_REF to $UPSTREAM_REMOTE/$BASE_REF. $BASE_REF must stay a clean upstream mirror." >&2
    exit 1
  fi
else
  git checkout -B "$BASE_REF" "$UPSTREAM_REMOTE/$BASE_REF"
fi

if [[ "$REBUILD" == "1" ]]; then
  echo "REBUILD=1: rebuilding $SYNC_BRANCH from $UPSTREAM_REMOTE/$BASE_REF (unlisted fork commits will be dropped)." >&2

  TMP="$(mktemp -d)"
  cleanup() { rm -rf "$TMP"; }
  trap cleanup EXIT

  copy_preserved() {
    local src_ref="$1"
    local dest="$2"
    local path
    for path in "${PRESERVE_PATHS[@]}"; do
      if git cat-file -e "$src_ref:$path" 2>/dev/null; then
        git checkout "$src_ref" -- "$path"
        if [[ -d "$path" ]]; then
          rm -rf "$dest/$path"
          mkdir -p "$dest/$(dirname "$path")"
          cp -a "$path" "$dest/$path"
        else
          mkdir -p "$dest/$(dirname "$path")"
          cp -a "$path" "$dest/$path"
        fi
      fi
    done
  }

  SOURCE_REF=""
  if git show-ref --verify --quiet "refs/remotes/$FORK_REMOTE/$IMAGE_BRANCH"; then
    SOURCE_REF="$FORK_REMOTE/$IMAGE_BRANCH"
  elif git show-ref --verify --quiet "refs/heads/$IMAGE_BRANCH"; then
    SOURCE_REF="$IMAGE_BRANCH"
  elif git show-ref --verify --quiet "refs/heads/$LEGACY_IMAGE_BRANCH"; then
    SOURCE_REF="$LEGACY_IMAGE_BRANCH"
  fi

  if [[ -n "$SOURCE_REF" ]]; then
    git checkout "$SOURCE_REF"
    copy_preserved "$SOURCE_REF" "$TMP"
  fi

  git checkout -B "$SYNC_BRANCH" "$UPSTREAM_REMOTE/$BASE_REF"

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

  merge_listed_branches
else
  # Work on a sync branch, never on main itself. Continue an already pushed
  # sync branch so a re-run stays a fast-forward; otherwise start at fork main.
  if git show-ref --verify --quiet "refs/remotes/$FORK_REMOTE/$SYNC_BRANCH"; then
    SYNC_START="$FORK_REMOTE/$SYNC_BRANCH"
  elif git show-ref --verify --quiet "refs/remotes/$FORK_REMOTE/$IMAGE_BRANCH"; then
    SYNC_START="$FORK_REMOTE/$IMAGE_BRANCH"
  else
    echo "Cannot find $FORK_REMOTE/$IMAGE_BRANCH to base the sync branch on." >&2
    exit 1
  fi
  git checkout -B "$SYNC_BRANCH" "$SYNC_START"

  if ! git merge --no-edit "$UPSTREAM_REMOTE/$BASE_REF"; then
    if ! resolve_package_json_version_conflict; then
      die_merge_conflict "Merge of $UPSTREAM_REMOTE/$BASE_REF into $IMAGE_BRANCH has conflicts that cannot be auto-resolved."
    fi
    git add package.json
    git commit --no-edit
    echo "Resolved package.json version conflict by taking the upstream version."
  fi

  merge_listed_branches
fi

# wackearl/image is intentionally not touched: it only changes through a PR
# (main -> wackearl/image) after the main PR is merged and approved.

echo "Sync branch $SYNC_BRANCH now includes:"
sed -n 's/^[[:space:]]*//; /^$/d; /^#/d; p' "$LIST_FILE"

# Nothing new compared to fork main: no branch, no PR.
if git diff --quiet "$FORK_REMOTE/$IMAGE_BRANCH" "$SYNC_BRANCH" \
  && git merge-base --is-ancestor "$UPSTREAM_REMOTE/$BASE_REF" "$FORK_REMOTE/$IMAGE_BRANCH"; then
  echo "Fork $IMAGE_BRANCH already contains $UPSTREAM_REMOTE/$BASE_REF. Nothing to sync."
  git checkout "$BASE_REF"
  git branch -D "$SYNC_BRANCH"
  exit 0
fi

# dev mirror PR: only when the fork's dev is behind upstream/dev.
DEV_PR_NEEDED=0
if git show-ref --verify --quiet "refs/remotes/$FORK_REMOTE/$BASE_REF"; then
  if [[ "$(git rev-parse "$FORK_REMOTE/$BASE_REF")" != "$(git rev-parse "$UPSTREAM_REMOTE/$BASE_REF")" ]]; then
    if git merge-base --is-ancestor "$FORK_REMOTE/$BASE_REF" "$UPSTREAM_REMOTE/$BASE_REF"; then
      DEV_PR_NEEDED=1
      git branch -f "$DEV_SYNC_BRANCH" "$UPSTREAM_REMOTE/$BASE_REF"
    else
      echo "Fork $BASE_REF is not an ancestor of $UPSTREAM_REMOTE/$BASE_REF. $BASE_REF must stay a clean upstream mirror." >&2
      exit 1
    fi
  fi
fi

if [[ "$PUSH" == "1" ]]; then
  # Plain pushes of sync/* branches only. No force, never main/dev/image.
  git push -u "$FORK_REMOTE" "$SYNC_BRANCH"
  if [[ "$DEV_PR_NEEDED" == "1" ]]; then
    git push -u "$FORK_REMOTE" "$DEV_SYNC_BRANCH"
  fi
  if [[ "$OPEN_PR" == "1" ]] && command -v gh >/dev/null 2>&1; then
    FORK_SLUG="$(git remote get-url "$FORK_REMOTE" | sed -E 's#^(https://github.com/|git@github.com:)##; s#\.git$##')"
    gh pr create --repo "$FORK_SLUG" --base "$IMAGE_BRANCH" --head "$SYNC_BRANCH" \
      --title "Sync upstream $UPSTREAM_VERSION" \
      --body "Merge $UPSTREAM_REMOTE/$BASE_REF ($UPSTREAM_VERSION) into $IMAGE_BRANCH. Do not merge without explicit approval." || true
    if [[ "$DEV_PR_NEEDED" == "1" ]]; then
      gh pr create --repo "$FORK_SLUG" --base "$BASE_REF" --head "$DEV_SYNC_BRANCH" \
        --title "Sync dev mirror to upstream $UPSTREAM_VERSION" \
        --body "Fast-forward the clean upstream mirror $BASE_REF to $UPSTREAM_REMOTE/$BASE_REF. Do not merge without explicit approval." || true
    fi
  else
    echo "Pushed. Open a PR: $SYNC_BRANCH -> $IMAGE_BRANCH$([[ "$DEV_PR_NEEDED" == "1" ]] && echo ", $DEV_SYNC_BRANCH -> $BASE_REF"). Do not merge without explicit approval."
  fi
else
  echo "Push skipped (set PUSH=1 to push $SYNC_BRANCH$([[ "$DEV_PR_NEEDED" == "1" ]] && echo " and $DEV_SYNC_BRANCH") to $FORK_REMOTE; main, dev and wackearl/image are never pushed)."
fi
