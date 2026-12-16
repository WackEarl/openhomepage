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
  local refs_before refs_after
  refs_before="$(snapshot_refs "$fork")"
  if ! run_script "$work" PUSH=1; then
    fail "PUSH=1 exited non-zero"
  else
    refs_after="$(snapshot_refs "$fork")"
    assert_eq "refs/heads/sync/dev-2.9.1
refs/heads/sync/upstream-2.9.1" "$(diff <(echo "$refs_before") <(echo "$refs_after") | sed -n 's/^> \([^ ]*\) .*/\1/p' | LC_ALL=C sort)" \
      "PUSH=1 adds exactly the two sync branches and changes no other ref"
    assert_eq "" "$(diff <(echo "$refs_before") <(echo "$refs_after") | sed -n 's/^< \([^ ]*\) .*/\1/p')" \
      "PUSH=1 changes or removes no existing ref"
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

# Every ref (name + SHA) of a bare repo, for "nothing changed at all" checks.
snapshot_refs() {
  git --git-dir="$1" for-each-ref --format='%(refname) %(objectname)'
}

# Run the script, capture stdout/stderr in $tmp/out and $tmp/err, set RC.
run_rc() {
  local work="$1" tmp="$2"
  shift 2
  set +e
  run_script "$work" "$@" >"$tmp/out" 2>"$tmp/err"
  RC=$?
  set -e
}

# Run the script (with PUSH=1 unless overridden) and require that it refuses:
# non-zero exit, a "Refusing" message, and no ref changed in the fork or the
# upstream remote, nor any local branch created or HEAD moved.
check_refusal() {
  local work="$1" tmp="$2" label="$3"
  shift 3
  local fork_before upstream_before local_before head_before
  fork_before="$(snapshot_refs "$tmp/fork.git")"
  upstream_before="$(snapshot_refs "$tmp/upstream.git")"
  local_before="$(git -C "$work" for-each-ref --format='%(refname) %(objectname)' refs/heads)"
  head_before="$(git -C "$work" rev-parse --abbrev-ref HEAD)"

  run_rc "$work" "$tmp" PUSH=1 "$@"

  if [[ "$RC" -ne 0 ]]; then
    pass "$label: exit code is non-zero ($RC)"
  else
    fail "$label: script exited 0"
  fi
  if grep -q "Refusing" "$tmp/err"; then
    pass "$label: stderr says Refusing"
  else
    fail "$label: stderr does not say Refusing: $(cat "$tmp/err")"
  fi
  assert_eq "$fork_before" "$(snapshot_refs "$tmp/fork.git")" "$label: no ref in the fork remote changed"
  assert_eq "$upstream_before" "$(snapshot_refs "$tmp/upstream.git")" "$label: no ref in the upstream remote changed"
  assert_eq "$local_before" "$(git -C "$work" for-each-ref --format='%(refname) %(objectname)' refs/heads)" \
    "$label: no local branch created or moved"
  assert_eq "$head_before" "$(git -C "$work" rev-parse --abbrev-ref HEAD)" "$label: HEAD did not move"
}

# Fresh fixture per case so one case can never mask another.
assert_refused() {
  local label="$1"
  shift
  local tmp work
  tmp="$(mktemp -d)"
  work="$tmp/work"
  local FORK_ONLY_SHA PRE_MAIN_SHA REMOTE_MAIN_BEFORE UPSTREAM_DEV_SHA
  setup_fixture "$work" 0 >/dev/null 2>&1
  check_refusal "$work" "$tmp" "$label" "$@"
  rm -rf "$tmp"
}

test_unsafe_branch_names_refused() {
  echo "=== test_unsafe_branch_names_refused ==="
  local b
  # SYNC_BRANCH values that must never be created or pushed. Includes every
  # case from the PR #6 review: +main (a forced push of main), feature/x,
  # release, Main, wackearl/Image.
  for b in '+main' '+sync/x' 'main' 'dev' 'wackearl/image' 'wackearl/Image' 'Main' 'release' \
    'feature/x' 'refs/heads/main' 'heads/main' 'sync' 'Sync/x' 'sync/' 'sync//x' 'sync/../main' \
    'sync/a b' 'sync/x:main' 'sync/x^' 'sync/x~1' 'sync/x*' 'sync/x?' 'sync/x[' 'sync/x\y' \
    'sync/x.lock' 'sync/.hidden' 'sync/x@{1}' 'sync/x;id' 'sync/$(id)'; do
    assert_refused "SYNC_BRANCH='$b'" "SYNC_BRANCH=$b"
  done
  for b in 'feature/y' 'main' '+main' 'dev' 'wackearl/image' 'sync/a b' 'sync/../dev'; do
    assert_refused "DEV_SYNC_BRANCH='$b'" "DEV_SYNC_BRANCH=$b"
  done
  # Refused even without PUSH=1: no local non-sync branch is created either.
  assert_refused "SYNC_BRANCH=feature/x with PUSH=0" SYNC_BRANCH=feature/x PUSH=0
  assert_refused "SYNC_BRANCH=main with REBUILD=1" SYNC_BRANCH=main REBUILD=1
  assert_refused "both sync branches identical" SYNC_BRANCH=sync/same DEV_SYNC_BRANCH=sync/same
  # A configured protected branch (IMAGE_BRANCH) must not double as a sync branch.
  assert_refused "IMAGE_BRANCH equals the sync branch" IMAGE_BRANCH=sync/upstream-2.9.1
  assert_refused "BASE_REF equals DEV_SYNC_BRANCH" DEV_SYNC_BRANCH=dev
}

test_custom_sync_names_pushed() {
  echo "=== test_custom_sync_names_pushed ==="
  local tmp work
  tmp="$(mktemp -d)"
  work="$tmp/work"
  local FORK_ONLY_SHA PRE_MAIN_SHA REMOTE_MAIN_BEFORE UPSTREAM_DEV_SHA
  setup_fixture "$work" 0 >/dev/null 2>&1
  local fork="$tmp/fork.git" before after
  before="$(snapshot_refs "$fork")"
  run_rc "$work" "$tmp" PUSH=1 SYNC_BRANCH=sync/custom-1.2_x DEV_SYNC_BRANCH=sync/dev/custom
  assert_eq "0" "$RC" "valid custom sync/* names are accepted"
  after="$(snapshot_refs "$fork")"
  assert_eq "refs/heads/sync/custom-1.2_x
refs/heads/sync/dev/custom" "$(diff <(echo "$before") <(echo "$after") | sed -n 's/^> \([^ ]*\) .*/\1/p' | LC_ALL=C sort)" \
    "exactly the two custom sync branches were added to the fork"
  assert_eq "$REMOTE_MAIN_BEFORE" "$(remote_sha "$fork" main)" "custom names: main untouched"
  rm -rf "$tmp"
}

test_fork_remote_guard() {
  echo "=== test_fork_remote_guard ==="
  local tmp work
  local FORK_ONLY_SHA PRE_MAIN_SHA REMOTE_MAIN_BEFORE UPSTREAM_DEV_SHA

  # FORK_REMOTE is the upstream remote itself.
  tmp="$(mktemp -d)"; work="$tmp/work"
  setup_fixture "$work" 0 >/dev/null 2>&1
  check_refusal "$work" "$tmp" "FORK_REMOTE=origin (the upstream remote)" FORK_REMOTE=origin
  if grep -q "both 'origin'" "$tmp/err"; then
    pass "FORK_REMOTE=origin: the message names the clash"
  else
    fail "FORK_REMOTE=origin: expected the 'both origin' message, got: $(cat "$tmp/err")"
  fi
  rm -rf "$tmp"

  # A second remote name for the same repository as upstream (also with a
  # trailing slash / different spelling).
  tmp="$(mktemp -d)"; work="$tmp/work"
  setup_fixture "$work" 0 >/dev/null 2>&1
  git -C "$work" remote add upstream-alias "$tmp/upstream.git/"
  check_refusal "$work" "$tmp" "FORK_REMOTE is an alias of the upstream URL" FORK_REMOTE=upstream-alias
  rm -rf "$tmp"

  # Fork remote whose push URL points at upstream.
  tmp="$(mktemp -d)"; work="$tmp/work"
  setup_fixture "$work" 0 >/dev/null 2>&1
  git -C "$work" remote set-url --push wackearl "$tmp/upstream.git"
  check_refusal "$work" "$tmp" "fork remote with a push URL at upstream"
  rm -rf "$tmp"

  # Upstream remote whose push URL is the fork repository (the other way round).
  tmp="$(mktemp -d)"; work="$tmp/work"
  setup_fixture "$work" 0 >/dev/null 2>&1
  git -C "$work" remote set-url --push origin "$tmp/fork.git"
  check_refusal "$work" "$tmp" "upstream remote with a push URL at the fork"
  rm -rf "$tmp"

  # The real upstream URL in any spelling, without network access.
  local url
  for url in https://github.com/gethomepage/homepage.git git@github.com:gethomepage/homepage.git \
    ssh://git@github.com/GetHomepage/Homepage; do
    tmp="$(mktemp -d)"; work="$tmp/work"
    setup_fixture "$work" 0 >/dev/null 2>&1
    git -C "$work" remote add real-upstream "$url"
    check_refusal "$work" "$tmp" "FORK_REMOTE=$url" FORK_REMOTE=real-upstream
    rm -rf "$tmp"
  done

  # Remotes that do not exist.
  tmp="$(mktemp -d)"; work="$tmp/work"
  setup_fixture "$work" 0 >/dev/null 2>&1
  check_refusal "$work" "$tmp" "missing fork remote" FORK_REMOTE=nope
  check_refusal "$work" "$tmp" "missing upstream remote" UPSTREAM_REMOTE=nope
  rm -rf "$tmp"
}

test_dirty_tree_refused() {
  echo "=== test_dirty_tree_refused ==="
  local tmp work
  local FORK_ONLY_SHA PRE_MAIN_SHA REMOTE_MAIN_BEFORE UPSTREAM_DEV_SHA
  tmp="$(mktemp -d)"; work="$tmp/work"
  setup_fixture "$work" 0 >/dev/null 2>&1
  echo "local edit" >> "$work/README.md"
  run_rc "$work" "$tmp" PUSH=1
  if [[ "$RC" -ne 0 ]] && grep -q "dirty" "$tmp/err"; then
    pass "tracked change: script aborts with a dirty-tree message"
  else
    fail "tracked change: expected non-zero exit and a dirty message (rc=$RC)"
  fi
  assert_eq "$PRE_MAIN_SHA" "$(git -C "$work" rev-parse HEAD)" "tracked change: HEAD did not move"
  assert_eq "<missing>" "$(remote_sha "$tmp/fork.git" sync/upstream-2.9.1)" "tracked change: nothing pushed"
  git -C "$work" checkout -q -- README.md
  echo "stray" > "$work/untracked-file.txt"
  run_rc "$work" "$tmp" PUSH=1
  if [[ "$RC" -ne 0 ]] && grep -q "dirty" "$tmp/err"; then
    pass "untracked file: script aborts with a dirty-tree message"
  else
    fail "untracked file: expected non-zero exit and a dirty message (rc=$RC)"
  fi
  assert_eq "<missing>" "$(remote_sha "$tmp/fork.git" sync/upstream-2.9.1)" "untracked file: nothing pushed"
  rm -rf "$tmp"
}

test_fails_fast_on_git_error() {
  echo "=== test_fails_fast_on_git_error ==="
  local tmp work
  local FORK_ONLY_SHA PRE_MAIN_SHA REMOTE_MAIN_BEFORE UPSTREAM_DEV_SHA
  tmp="$(mktemp -d)"; work="$tmp/work"
  setup_fixture "$work" 0 >/dev/null 2>&1
  local before
  before="$(snapshot_refs "$tmp/fork.git")"
  # git fetch fails (128). With set -e the script stops right there; without
  # it the run would carry on and fail later with a different code.
  run_rc "$work" "$tmp" PUSH=1 BASE_REF=does-not-exist
  assert_eq "128" "$RC" "a failing git fetch stops the script immediately (set -e)"
  assert_eq "$before" "$(snapshot_refs "$tmp/fork.git")" "failed fetch: nothing pushed"
  rm -rf "$tmp"
}

test_never_forces() {
  echo "=== test_never_forces ==="
  local tmp work
  local FORK_ONLY_SHA PRE_MAIN_SHA REMOTE_MAIN_BEFORE UPSTREAM_DEV_SHA
  tmp="$(mktemp -d)"; work="$tmp/work"
  setup_fixture "$work" 0 >/dev/null 2>&1
  local fork="$tmp/fork.git" sync="sync/upstream-2.9.1" published
  run_rc "$work" "$tmp" PUSH=1
  assert_eq "0" "$RC" "first push of the sync branch succeeds"
  published="$(remote_sha "$fork" "$sync")"

  # REBUILD=1 recreates the sync branch from upstream/dev: its history is not a
  # descendant of what is already on the fork. A plain push must be rejected;
  # a forced one (--force, +refspec, --force-with-lease) would overwrite it.
  local before_all
  before_all="$(snapshot_refs "$fork")"
  run_rc "$work" "$tmp" PUSH=1 REBUILD=1
  if git -C "$work" merge-base --is-ancestor "$published" "$sync"; then
    fail "scenario broken: the rebuilt sync branch descends from the published one"
  else
    pass "scenario: the rebuilt sync branch diverges from the published one"
  fi
  if [[ "$RC" -ne 0 ]]; then
    pass "non-fast-forward push is rejected (exit $RC)"
  else
    fail "non-fast-forward push was accepted"
  fi
  assert_eq "$published" "$(remote_sha "$fork" "$sync")" "published sync branch is not overwritten"
  assert_eq "$before_all" "$(snapshot_refs "$fork")" "no ref in the fork changed"
  rm -rf "$tmp"
}

test_rebuild_pushes_only_sync_branches() {
  echo "=== test_rebuild_pushes_only_sync_branches ==="
  local tmp work
  local FORK_ONLY_SHA PRE_MAIN_SHA REMOTE_MAIN_BEFORE UPSTREAM_DEV_SHA
  tmp="$(mktemp -d)"; work="$tmp/work"
  setup_fixture "$work" 0 >/dev/null 2>&1
  local fork="$tmp/fork.git" before after
  before="$(snapshot_refs "$fork")"
  run_rc "$work" "$tmp" PUSH=1 REBUILD=1
  assert_eq "0" "$RC" "REBUILD=1 PUSH=1 succeeds on a fresh sync branch"
  after="$(snapshot_refs "$fork")"
  assert_eq "refs/heads/sync/dev-2.9.1
refs/heads/sync/upstream-2.9.1" "$(diff <(echo "$before") <(echo "$after") | sed -n 's/^> \([^ ]*\) .*/\1/p' | LC_ALL=C sort)" \
    "REBUILD=1 adds only the two sync branches to the fork"
  assert_ok "rebuilt sync branch contains the listed branch" test -f "$work/src/listed-widget.txt"
  assert_ok "rebuilt sync branch restored fork files" test -f "$work/AGENTS.md"
  rm -rf "$tmp"
}

test_prunes_stale_sync_ref() {
  echo "=== test_prunes_stale_sync_ref ==="
  local tmp work
  local FORK_ONLY_SHA PRE_MAIN_SHA REMOTE_MAIN_BEFORE UPSTREAM_DEV_SHA
  tmp="$(mktemp -d)"; work="$tmp/work"
  setup_fixture "$work" 0 >/dev/null 2>&1
  local fork="$tmp/fork.git" sync="sync/upstream-2.9.1"
  run_rc "$work" "$tmp" PUSH=1
  assert_eq "0" "$RC" "first run pushes the sync branch"

  # The PR is merged and GitHub deletes the branch; later work lands on main.
  git --git-dir="$fork" branch -q -D "$sync"
  git -C "$work" checkout -q main
  echo "landed later" > "$work/src/landed-later.txt"
  git -C "$work" add src/landed-later.txt
  git -C "$work" commit -q -m "Fix: landed on main after the sync PR"
  git -C "$work" push -q wackearl main
  local landed
  landed="$(git -C "$work" rev-parse HEAD)"

  run_rc "$work" "$tmp" PUSH=1
  assert_eq "0" "$RC" "second run succeeds"
  if git --git-dir="$fork" merge-base --is-ancestor "$landed" "refs/heads/$sync"; then
    pass "re-created sync branch is based on current fork main, not a stale ref"
  else
    fail "re-created sync branch does not contain the commit that landed on main"
  fi
  rm -rf "$tmp"
}

test_dev_mirror_cases() {
  echo "=== test_dev_mirror_cases ==="
  local tmp work fork
  local FORK_ONLY_SHA PRE_MAIN_SHA REMOTE_MAIN_BEFORE UPSTREAM_DEV_SHA

  # a) main current, dev behind: only the dev mirror PR branch is pushed.
  tmp="$(mktemp -d)"; work="$tmp/work"; fork="$tmp/fork.git"
  setup_fixture "$work" 0 >/dev/null 2>&1
  git -C "$work" fetch -q origin
  git -C "$work" checkout -q main
  git -C "$work" merge -q --no-edit -X ours origin/dev
  git -C "$work" push -q wackearl main
  local dev_before
  dev_before="$(remote_sha "$fork" dev)"
  run_rc "$work" "$tmp" PUSH=1
  assert_eq "0" "$RC" "main current, dev behind: run succeeds"
  assert_eq "$UPSTREAM_DEV_SHA" "$(remote_sha "$fork" sync/dev-2.9.1)" "main current, dev behind: sync/dev-2.9.1 is pushed"
  assert_eq "<missing>" "$(remote_sha "$fork" sync/upstream-2.9.1)" "main current, dev behind: no sync/upstream branch"
  assert_eq "$dev_before" "$(remote_sha "$fork" dev)" "main current, dev behind: fork dev is untouched"
  rm -rf "$tmp"

  # b) main current and dev current: nothing at all.
  tmp="$(mktemp -d)"; work="$tmp/work"; fork="$tmp/fork.git"
  setup_fixture "$work" 0 >/dev/null 2>&1
  git -C "$work" fetch -q origin
  git -C "$work" checkout -q main
  git -C "$work" merge -q --no-edit -X ours origin/dev
  git -C "$work" push -q wackearl main
  git -C "$work" push -q wackearl origin/dev:refs/heads/dev
  local before
  before="$(snapshot_refs "$fork")"
  run_rc "$work" "$tmp" PUSH=1
  assert_eq "0" "$RC" "everything current: run succeeds"
  assert_eq "$before" "$(snapshot_refs "$fork")" "everything current: nothing is pushed"
  if grep -q "Nothing to sync" "$tmp/out"; then pass "everything current: says nothing to sync"; else fail "everything current: missing 'Nothing to sync'"; fi
  assert_eq "" "$(git -C "$work" for-each-ref --format='%(refname)' 'refs/heads/sync/*')" "everything current: no local sync branch left"
  rm -rf "$tmp"

  # c) main behind, dev current: only the main PR branch is pushed.
  tmp="$(mktemp -d)"; work="$tmp/work"; fork="$tmp/fork.git"
  setup_fixture "$work" 0 >/dev/null 2>&1
  git -C "$work" fetch -q origin
  git -C "$work" push -q wackearl origin/dev:refs/heads/dev
  run_rc "$work" "$tmp" PUSH=1
  assert_eq "0" "$RC" "main behind, dev current: run succeeds"
  assert_ok "main behind, dev current: sync/upstream-2.9.1 is pushed" test "$(remote_sha "$fork" sync/upstream-2.9.1)" != "<missing>"
  assert_eq "<missing>" "$(remote_sha "$fork" sync/dev-2.9.1)" "main behind, dev current: no sync/dev branch is pushed"
  assert_eq "" "$(git -C "$work" for-each-ref --format='%(refname)' 'refs/heads/sync/dev-*')" "main behind, dev current: no local sync/dev branch"
  rm -rf "$tmp"

  # d) fork dev has commits that are not in upstream: it must stay a clean mirror.
  tmp="$(mktemp -d)"; work="$tmp/work"; fork="$tmp/fork.git"
  setup_fixture "$work" 0 >/dev/null 2>&1
  git clone -q "$fork" "$tmp/divclone"
  git -C "$tmp/divclone" config user.name "Sync Test"
  git -C "$tmp/divclone" config user.email "sync-test@example.com"
  git -C "$tmp/divclone" config commit.gpgsign false
  git -C "$tmp/divclone" checkout -q dev
  echo "fork-only dev commit" > "$tmp/divclone/dev-only.txt"
  git -C "$tmp/divclone" add dev-only.txt
  git -C "$tmp/divclone" commit -q -m "Chore: commit that makes fork dev diverge"
  git -C "$tmp/divclone" push -q origin dev
  before="$(snapshot_refs "$fork")"
  run_rc "$work" "$tmp" PUSH=1
  if [[ "$RC" -ne 0 ]] && grep -q "clean upstream mirror" "$tmp/err"; then
    pass "diverged fork dev: refused with a mirror message"
  else
    fail "diverged fork dev: expected non-zero exit and a mirror message (rc=$RC)"
  fi
  assert_eq "$before" "$(snapshot_refs "$fork")" "diverged fork dev: nothing pushed"
  rm -rf "$tmp"

  # e) local dev mirror has diverged from upstream: cannot fast-forward.
  tmp="$(mktemp -d)"; work="$tmp/work"; fork="$tmp/fork.git"
  setup_fixture "$work" 0 >/dev/null 2>&1
  git -C "$work" checkout -q dev
  echo "local dev commit" > "$work/local-dev.txt"
  git -C "$work" add local-dev.txt
  git -C "$work" commit -q -m "Chore: local commit on the dev mirror"
  git -C "$work" checkout -q main
  before="$(snapshot_refs "$fork")"
  run_rc "$work" "$tmp" PUSH=1
  if [[ "$RC" -ne 0 ]] && grep -q "Cannot fast-forward" "$tmp/err"; then
    pass "diverged local dev: refused (cannot fast-forward)"
  else
    fail "diverged local dev: expected non-zero exit and 'Cannot fast-forward' (rc=$RC)"
  fi
  assert_eq "$before" "$(snapshot_refs "$fork")" "diverged local dev: nothing pushed"
  rm -rf "$tmp"
}

test_listed_branch_merged_by_default() {
  echo "=== test_listed_branch_merged_by_default ==="
  local tmp work
  local FORK_ONLY_SHA PRE_MAIN_SHA REMOTE_MAIN_BEFORE UPSTREAM_DEV_SHA
  tmp="$(mktemp -d)"; work="$tmp/work"
  setup_fixture "$work" 0 >/dev/null 2>&1
  # A listed branch that main does not contain yet.
  git -C "$work" checkout -q -b feat/late-widget dev
  echo "late widget" > "$work/src-late-widget.txt"
  git -C "$work" add src-late-widget.txt
  git -C "$work" commit -q -m "Feat: late widget"
  git -C "$work" checkout -q main
  echo "feat/late-widget" >> "$work/.wackearl/image-branches"
  git -C "$work" add .wackearl/image-branches
  git -C "$work" commit -q -m "Chore: list the late widget branch"
  git -C "$work" push -q wackearl main feat/late-widget
  run_rc "$work" "$tmp" PUSH=0
  assert_eq "0" "$RC" "default flow with an unmerged listed branch succeeds"
  assert_ok "default flow merges the listed branch into the sync branch" test -f "$work/src-late-widget.txt"
  local subjects
  subjects="$(git -C "$work" log --format=%s)"
  if grep -q "Merge feat/late-widget into main" <<<"$subjects"; then
    pass "default flow records the listed-branch merge"
  else
    fail "default flow did not record a merge of feat/late-widget"
  fi
  rm -rf "$tmp"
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
test_unsafe_branch_names_refused
test_custom_sync_names_pushed
test_fork_remote_guard
test_dirty_tree_refused
test_fails_fast_on_git_error
test_never_forces
test_rebuild_pushes_only_sync_branches
test_prunes_stale_sync_ref
test_dev_mirror_cases
test_listed_branch_merged_by_default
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
