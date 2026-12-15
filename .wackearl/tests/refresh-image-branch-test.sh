#!/usr/bin/env bash
# Regression tests for .wackearl/refresh-image-branch.sh
#
# Run from the repository root or this directory:
#   bash .wackearl/tests/refresh-image-branch-test.sh
#   bash .wackearl/tests/refresh-image-branch-test.sh /path/to/script
set -euo pipefail

TEST_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEFAULT_SCRIPT="$(cd "$TEST_DIR/.." && pwd)/refresh-image-branch.sh"
SCRIPT_UNDER_TEST="${1:-$DEFAULT_SCRIPT}"

if [[ ! -f "$SCRIPT_UNDER_TEST" ]]; then
  echo "Script not found: $SCRIPT_UNDER_TEST" >&2
  exit 1
fi

SCRIPT_UNDER_TEST="$(cd "$(dirname "$SCRIPT_UNDER_TEST")" && pwd)/$(basename "$SCRIPT_UNDER_TEST")"

failures=0
passes=0

pass() {
  echo "PASS: $*"
  passes=$((passes + 1))
}

fail() {
  echo "FAIL: $*" >&2
  failures=$((failures + 1))
}

assert_eq() {
  local expected="$1" actual="$2" message="$3"
  if [[ "$expected" == "$actual" ]]; then
    pass "$message"
  else
    fail "$message (expected '$expected', got '$actual')"
  fi
}

assert_ok() {
  local message="$1"
  shift
  if "$@"; then
    pass "$message"
  else
    fail "$message"
  fi
}

git_init_repo() {
  local dir="$1" branch="$2"
  git init -q -b "$branch" "$dir"
  git -C "$dir" config user.name "Sync Test"
  git -C "$dir" config user.email "sync-test@example.com"
  git -C "$dir" config commit.gpgsign false
}

package_json() {
  local version="$1"
  local extra="${2:-}"
  # Keep a shared field after version so a fork-only trailing key is
  # auto-merged and the conflict hunk stays on the version line.
  if [[ -n "$extra" ]]; then
    printf '{\n  "name": "homepage",\n  "version": "%s",\n  "license": "GPL-3.0",\n  %s\n}\n' "$version" "$extra"
  else
    printf '{\n  "name": "homepage",\n  "version": "%s",\n  "license": "GPL-3.0"\n}\n' "$version"
  fi
}

# Build a temp fork: upstream/dev starts at 2.8.0, fork main adds fork-only
# files and a unique commit plus package.json 2.8.1 with a fork-only field,
# then upstream/dev moves to 2.9.1 and a new file. Optional extra conflict.
setup_fixture() {
  local work="$1"
  local extra_conflict="${2:-0}"

  local root upstream_bare fork_bare seed
  root="$(dirname "$work")"
  upstream_bare="$root/upstream.git"
  fork_bare="$root/fork.git"
  seed="$root/seed"

  git_init_repo "$seed" dev
  package_json "2.8.0" > "$seed/package.json"
  echo "upstream-1" > "$seed/src-app.txt"
  git -C "$seed" add package.json src-app.txt
  git -C "$seed" commit -q -m "Initial upstream 2.8.0"

  git clone -q --bare "$seed" "$upstream_bare"
  git clone -q --bare "$seed" "$fork_bare"
  git clone -q --origin origin "$upstream_bare" "$work"
  git -C "$work" config user.name "Sync Test"
  git -C "$work" config user.email "sync-test@example.com"
  git -C "$work" config commit.gpgsign false
  git -C "$work" remote add wackearl "$fork_bare"

  # Listed feature branch is cut from the upstream base so it does not
  # carry later fork package.json edits. It is merged into main afterwards.
  git -C "$work" checkout -q -b feat/listed-widget
  mkdir -p "$work/src"
  echo "listed widget" > "$work/src/listed-widget.txt"
  git -C "$work" add src/listed-widget.txt
  git -C "$work" commit -q -m "Feat: listed widget"
  git -C "$work" checkout -q dev

  # Fork main starts from the same upstream commit, then adds fork work.
  git -C "$work" checkout -q -b main
  mkdir -p "$work/.wackearl" "$work/.github/workflows" "$work/src"
  cp "$SCRIPT_UNDER_TEST" "$work/.wackearl/refresh-image-branch.sh"
  chmod +x "$work/.wackearl/refresh-image-branch.sh"
  cat > "$work/.wackearl/image-branches" <<'EOF'
# Feature branches merged into main after the upstream sync.
feat/listed-widget
EOF
  echo "fork readme" > "$work/README.md"
  echo "fork contributing" > "$work/CONTRIBUTING.md"
  echo "fork agents" > "$work/AGENTS.md"
  echo "name: Tests" > "$work/.github/workflows/test.yml"
  echo "name: Publish fork image" > "$work/.github/workflows/docker-publish-fork.yml"
  echo "name: Make GHCR package public" > "$work/.github/workflows/ghcr-make-public.yml"
  package_json "2.8.1" '"description": "fork"' > "$work/package.json"
  git -C "$work" add README.md CONTRIBUTING.md AGENTS.md .wackearl .github/workflows package.json
  git -C "$work" commit -q -m "Chore: restore openhomepage fork docs and image publish helpers"
  git -C "$work" merge -q --no-ff --no-edit -m "Merge feat/listed-widget into main" feat/listed-widget

  # Fork-only commit that is not on any listed branch and not a preserved path.
  echo "unique fork fix" > "$work/src/fork-only.txt"
  git -C "$work" add src/fork-only.txt
  git -C "$work" commit -q -m "Fix: fork-only change that must survive a sync"
  FORK_ONLY_SHA="$(git -C "$work" rev-parse HEAD)"

  git -C "$work" branch -f wackearl/image main
  git -C "$work" push -q wackearl dev main feat/listed-widget wackearl/image

  # Advance upstream: version bump and a new file (and optional conflict).
  git clone -q "$upstream_bare" "$root/upstream-work"
  git -C "$root/upstream-work" config user.name "Upstream"
  git -C "$root/upstream-work" config user.email "upstream@example.com"
  git -C "$root/upstream-work" config commit.gpgsign false
  package_json "2.9.1" > "$root/upstream-work/package.json"
  echo "upstream-2" > "$root/upstream-work/src-app.txt"
  echo "new upstream file" > "$root/upstream-work/upstream-new.txt"
  git -C "$root/upstream-work" add package.json src-app.txt upstream-new.txt
  if [[ "$extra_conflict" == "1" ]]; then
    echo "upstream edit" > "$root/upstream-work/src-app.txt"
    git -C "$root/upstream-work" add src-app.txt
  fi
  git -C "$root/upstream-work" commit -q -m "Release 2.9.1"
  git -C "$root/upstream-work" push -q origin dev

  if [[ "$extra_conflict" == "1" ]]; then
    # Conflicting edit on the same file on main, already pushed to the fork.
    echo "fork edit" > "$work/src-app.txt"
    git -C "$work" add src-app.txt
    git -C "$work" commit -q -m "Fix: fork edit that will conflict"
    git -C "$work" push -q wackearl main
    git -C "$work" branch -f wackearl/image main
    git -C "$work" push -q wackearl wackearl/image
  fi

  # Record pre-sync SHAs after all fixture commits.
  FORK_ONLY_SHA="$(git -C "$work" log --pretty=%H --grep='Fix: fork-only change that must survive a sync' -1)"
  PRE_MAIN_SHA="$(git -C "$work" rev-parse main)"
  REMOTE_MAIN_BEFORE="$(git --git-dir="$fork_bare" rev-parse refs/heads/main)"
  UPSTREAM_DEV_SHA="$(git --git-dir="$upstream_bare" rev-parse refs/heads/dev)"
}

json_field() {
  python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get(sys.argv[2], ""))' "$1" "$2"
}

run_script() {
  local work="$1"
  shift
  # Remaining args are env assignments in KEY=VAL form, then optional script args.
  env -C "$work" "$@" bash ".wackearl/refresh-image-branch.sh"
}

remote_sha() {
  git --git-dir="$1" rev-parse --verify -q "refs/heads/$2" 2>/dev/null || echo "<missing>"
}

test_sync_preserves_fork_work() {
  echo "=== test_sync_preserves_fork_work ==="
  local tmp work
  tmp="$(mktemp -d)"
  work="$tmp/work"
  trap 'rm -rf "$tmp"' RETURN

  local FORK_ONLY_SHA PRE_MAIN_SHA REMOTE_MAIN_BEFORE UPSTREAM_DEV_SHA
  setup_fixture "$work" 0
  local fork="$tmp/fork.git"
  local remote_dev_before remote_image_before sync dev_sync
  remote_dev_before="$(remote_sha "$fork" dev)"
  remote_image_before="$(remote_sha "$fork" wackearl/image)"
  sync="sync/upstream-2.9.1"
  dev_sync="sync/dev-2.9.1"

  # Default must not push.
  if ! run_script "$work" PUSH=0; then
    fail "sync script exited non-zero on a version-only package.json conflict"
    git -C "$work" status || true
    return
  fi

  local sync_sha version description
  sync_sha="$(git -C "$work" rev-parse "$sync")"
  version="$(json_field "$work/package.json" version)"
  description="$(json_field "$work/package.json" description)"

  assert_eq "$sync" "$(git -C "$work" rev-parse --abbrev-ref HEAD)" "work happens on the sync branch"
  assert_eq "$PRE_MAIN_SHA" "$(git -C "$work" rev-parse main)" "local main is not touched"
  if git -C "$work" merge-base --is-ancestor "$FORK_ONLY_SHA" "$sync"; then
    pass "fork-only commit is an ancestor of the sync branch"
  else
    fail "fork-only commit $FORK_ONLY_SHA is not an ancestor of $sync"
  fi

  assert_ok "fork-only file src/fork-only.txt survived" test -f "$work/src/fork-only.txt"
  assert_eq "unique fork fix" "$(cat "$work/src/fork-only.txt")" "fork-only file content is unchanged"
  assert_ok "listed widget file survived" test -f "$work/src/listed-widget.txt"
  assert_eq "fork readme" "$(cat "$work/README.md")" "README.md survived"
  assert_eq "fork contributing" "$(cat "$work/CONTRIBUTING.md")" "CONTRIBUTING.md survived"
  assert_eq "fork agents" "$(cat "$work/AGENTS.md")" "AGENTS.md survived"
  assert_ok "fork test workflow survived" test -f "$work/.github/workflows/test.yml"
  assert_ok "fork publish workflow survived" test -f "$work/.github/workflows/docker-publish-fork.yml"
  assert_ok "fork ghcr-make-public workflow survived" test -f "$work/.github/workflows/ghcr-make-public.yml"
  assert_ok "new upstream file is present" test -f "$work/upstream-new.txt"
  assert_eq "upstream-2" "$(cat "$work/src-app.txt")" "shared file took the upstream update"
  assert_eq "2.9.1" "$version" "package.json version is the upstream version"
  assert_eq "fork" "$description" "fork-only package.json field survived"
  assert_eq "$UPSTREAM_DEV_SHA" "$(git -C "$work" rev-parse "$dev_sync")" \
    "$dev_sync points at upstream/dev"
  assert_eq "$REMOTE_MAIN_BEFORE" "$(remote_sha "$fork" main)" "PUSH=0 did not update the fork remote main"
  assert_eq "<missing>" "$(remote_sha "$fork" "$sync")" "PUSH=0 did not push the sync branch"

  # PUSH=1 publishes ONLY the sync branches.
  if ! run_script "$work" PUSH=1; then
    fail "PUSH=1 exited non-zero"
  else
    # The merge commit is rebuilt by each run (timestamps may differ), so
    # compare with the local branch of this run.
    sync_sha="$(git -C "$work" rev-parse "$sync")"
    assert_eq "$sync_sha" "$(remote_sha "$fork" "$sync")" "PUSH=1 pushes $sync"
    assert_eq "$UPSTREAM_DEV_SHA" "$(remote_sha "$fork" "$dev_sync")" "PUSH=1 pushes $dev_sync"
    assert_eq "$REMOTE_MAIN_BEFORE" "$(remote_sha "$fork" main)" "PUSH=1 never pushes main"
    assert_eq "$remote_dev_before" "$(remote_sha "$fork" dev)" "PUSH=1 never pushes dev"
    assert_eq "$remote_image_before" "$(remote_sha "$fork" wackearl/image)" "PUSH=1 never pushes wackearl/image"
  fi

  # Re-running with the sync branch already on the fork is a clean no-op push.
  if ! run_script "$work" PUSH=1; then
    fail "PUSH=1 re-run exited non-zero"
  else
    assert_eq "$sync_sha" "$(remote_sha "$fork" "$sync")" "re-run keeps the pushed sync branch unchanged"
    assert_eq "$REMOTE_MAIN_BEFORE" "$(remote_sha "$fork" main)" "re-run never pushes main"
  fi
}

test_nothing_to_sync() {
  echo "=== test_nothing_to_sync ==="
  local tmp work
  tmp="$(mktemp -d)"
  work="$tmp/work"
  trap 'rm -rf "$tmp"' RETURN

  local FORK_ONLY_SHA PRE_MAIN_SHA REMOTE_MAIN_BEFORE UPSTREAM_DEV_SHA
  setup_fixture "$work" 0
  # Fork main already contains upstream/dev.
  git -C "$work" fetch -q origin
  git -C "$work" checkout -q main
  git -C "$work" merge -q --no-edit -X ours origin/dev
  git -C "$work" push -q wackearl main

  if ! run_script "$work" PUSH=1 >"$tmp/out" 2>&1; then
    fail "nothing-to-sync run exited non-zero"
    cat "$tmp/out" >&2
    return
  fi
  assert_eq "<missing>" "$(remote_sha "$tmp/fork.git" sync/upstream-2.9.1)" "no sync branch is pushed when there is nothing to sync"
  if git -C "$work" show-ref --verify --quiet refs/heads/sync/upstream-2.9.1; then
    fail "empty local sync branch was left behind"
  else
    pass "empty local sync branch was removed"
  fi
}

test_protected_branch_refused() {
  echo "=== test_protected_branch_refused ==="
  local tmp work b
  tmp="$(mktemp -d)"
  work="$tmp/work"
  trap 'rm -rf "$tmp"' RETURN

  local FORK_ONLY_SHA PRE_MAIN_SHA REMOTE_MAIN_BEFORE UPSTREAM_DEV_SHA
  setup_fixture "$work" 0
  for b in main dev wackearl/image; do
    if run_script "$work" PUSH=1 SYNC_BRANCH="$b" >/dev/null 2>&1; then
      fail "script accepted protected branch $b as sync branch"
    else
      pass "script refuses protected branch $b as sync branch"
    fi
  done
  assert_eq "$REMOTE_MAIN_BEFORE" "$(remote_sha "$tmp/fork.git" main)" "remote main untouched after refusals"
}

test_other_conflict_aborts_without_push() {
  echo "=== test_other_conflict_aborts_without_push ==="
  local tmp work
  tmp="$(mktemp -d)"
  work="$tmp/work"
  trap 'rm -rf "$tmp"' RETURN

  local FORK_ONLY_SHA PRE_MAIN_SHA REMOTE_MAIN_BEFORE UPSTREAM_DEV_SHA
  setup_fixture "$work" 1
  local fork="$tmp/fork.git" remote_image_before
  remote_image_before="$(remote_sha "$fork" wackearl/image)"

  set +e
  run_script "$work" PUSH=1 >"$tmp/script.out" 2>"$tmp/script.err"
  local rc=$?
  set -e

  if [[ "$rc" -ne 0 ]]; then
    pass "script exits non-zero when a non-version conflict exists"
  else
    fail "script exited 0 despite a conflict in src-app.txt"
  fi

  assert_eq "$PRE_MAIN_SHA" "$(git -C "$work" rev-parse main)" \
    "main stays at the pre-merge commit after a conflict"
  assert_eq "$REMOTE_MAIN_BEFORE" "$(remote_sha "$fork" main)" \
    "conflict path does not push main even with PUSH=1"
  assert_eq "$remote_image_before" "$(remote_sha "$fork" wackearl/image)" \
    "conflict path does not push wackearl/image even with PUSH=1"
  assert_eq "<missing>" "$(remote_sha "$fork" sync/upstream-2.9.1)" \
    "conflict path does not push the sync branch"
  if git -C "$work" rev-parse -q --verify MERGE_HEAD >/dev/null; then
    fail "merge was left in progress after a conflict"
  else
    pass "merge was aborted after a conflict"
  fi
  if grep -q "No branches were pushed" "$tmp/script.err"; then
    pass "error message says nothing was pushed"
  else
    fail "error message should say the merge was aborted and nothing was pushed"
    echo "----- stderr -----" >&2
    cat "$tmp/script.err" >&2
  fi
}

test_sync_preserves_fork_work
test_nothing_to_sync
test_protected_branch_refused
if grep -q resolve_package_json_version_conflict "$SCRIPT_UNDER_TEST"; then
  test_other_conflict_aborts_without_push
else
  echo "=== test_other_conflict_aborts_without_push ==="
  echo "SKIP: script under test does not implement merge conflict handling"
fi

echo
echo "Results: $passes passed, $failures failed (script: $SCRIPT_UNDER_TEST)"
if [[ "$failures" -ne 0 ]]; then
  exit 1
fi
