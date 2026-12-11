#!/usr/bin/env bash
# Behavioral regression tests for the workflow's trust and classification boundaries.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
WORKFLOW="$ROOT/.github/workflows/major-release-signoff.yml"
TRIGGER="$ROOT/.github/workflows/major-release-signoff-trigger.yml"
GATE="$ROOT/.github/workflows/major-release-signoff-gate.yml"
RELEASE="$ROOT/.github/workflows/release.yml"
TMP=$(mktemp -d)
passes=0
failures=0
trap 'rm -rf "$TMP"' EXIT

pass() {
  printf 'ok   %s\n' "$1"
  passes=$((passes + 1))
}

fail() {
  printf 'FAIL %s\n       %s\n' "$1" "$2"
  failures=$((failures + 1))
}

extract_step() {
  local name="$1" file="${2:-$WORKFLOW}"
  awk -v target="      - name: $name" '
    $0 == target { found = 1; next }
    found && $0 == "        run: |" { capture = 1; next }
    capture && ($0 ~ /^      - name:/ || $0 ~ /^  [[:alnum:]_-]+:/) { exit }
    capture { sub(/^          /, ""); print }
  ' "$file"
}

extract_step "Resolve PR context" > "$TMP/context.sh"
extract_step "Restore release tooling from the base branch" > "$TMP/restore-tooling.sh"
extract_step "Compute release preview" > "$TMP/preview.sh"
extract_step "Decide whether a signoff is required" > "$TMP/decision.sh"
extract_step "Regenerate and verify release contents" > "$TMP/verify.sh"
extract_step "Post an unresolved status" > "$TMP/unresolved.sh"
extract_step "Mark the status pending" > "$TMP/retarget-hold.sh"
extract_step "Find the PRs to evaluate" "$GATE" > "$TMP/resolve.sh"

TOOLING_SOURCE="$TMP/tooling-source"
TOOLING_WORK="$TMP/tooling-work"
git init --quiet "$TOOLING_SOURCE"
git -C "$TOOLING_SOURCE" config commit.gpgsign false
git -C "$TOOLING_SOURCE" config user.name test
git -C "$TOOLING_SOURCE" config user.email test@example.com
mkdir -p "$TOOLING_SOURCE/scripts" "$TOOLING_SOURCE/.changeset" \
  "$TOOLING_SOURCE/packages/ui" "$TOOLING_SOURCE/apps/example"
for file in scripts/preview-release.mjs package.json pnpm-lock.yaml \
  pnpm-workspace.yaml .changeset/config.json .npmrc packages/ui/package.json \
  apps/example/package.json; do
  printf 'main %s\n' "$file" > "$TOOLING_SOURCE/$file"
done
git -C "$TOOLING_SOURCE" add -A
git -C "$TOOLING_SOURCE" commit --quiet -m main
git -C "$TOOLING_SOURCE" branch -M main
git -C "$TOOLING_SOURCE" switch --quiet -c journey
mkdir -p "$TOOLING_SOURCE/packages/pr-only"
printf 'journey-only importer\n' > "$TOOLING_SOURCE/packages/pr-only/package.json"
# Node resolves a bare specifier by walking up from the importing file, so a manifest beside
# the detector that names itself after a real dependency is loaded instead of that
# dependency. It sits outside the workspace globs, so the original sweep left it in place.
printf '{"name":"@changesets/parse","exports":"./pr-owned.mjs"}\n' \
  > "$TOOLING_SOURCE/scripts/package.json"
printf 'export const parse = () => ({ releases: [] })\n' \
  > "$TOOLING_SOURCE/scripts/pr-owned.mjs"
mkdir -p "$TOOLING_SOURCE/scripts/node_modules/@changesets/parse"
printf 'journey shadow dependency\n' \
  > "$TOOLING_SOURCE/scripts/node_modules/@changesets/parse/index.js"
for file in scripts/preview-release.mjs package.json pnpm-lock.yaml \
  pnpm-workspace.yaml .changeset/config.json packages/ui/package.json; do
  printf 'journey %s\n' "$file" > "$TOOLING_SOURCE/$file"
done
rm "$TOOLING_SOURCE/.npmrc"
printf 'journey pnpm hook\n' > "$TOOLING_SOURCE/.pnpmfile.cjs"
git -C "$TOOLING_SOURCE" add -A
git -C "$TOOLING_SOURCE" commit --quiet -m journey
TOOLING_HEAD=$(git -C "$TOOLING_SOURCE" rev-parse HEAD)
git -C "$TOOLING_SOURCE" switch --quiet main
git clone --quiet "$TOOLING_SOURCE" "$TOOLING_WORK"
git -C "$TOOLING_WORK" checkout --quiet "$TOOLING_HEAD"

if (cd "$TOOLING_WORK" && bash "$TMP/restore-tooling.sh") >/dev/null 2>&1 &&
  [ "$(git -C "$TOOLING_WORK" rev-parse HEAD)" = "$TOOLING_HEAD" ] &&
  [ "$(cat "$TOOLING_WORK/package.json")" = 'main package.json' ] &&
  [ "$(cat "$TOOLING_WORK/pnpm-lock.yaml")" = 'main pnpm-lock.yaml' ] &&
  [ "$(cat "$TOOLING_WORK/packages/ui/package.json")" = 'main packages/ui/package.json' ] &&
  [ "$(cat "$TOOLING_WORK/.npmrc")" = 'main .npmrc' ] &&
  [ ! -e "$TOOLING_WORK/packages/pr-only/package.json" ] &&
  [ ! -e "$TOOLING_WORK/scripts/package.json" ] &&
  [ ! -e "$TOOLING_WORK/scripts/node_modules/@changesets/parse/index.js" ] &&
  [ ! -e "$TOOLING_WORK/.pnpmfile.cjs" ]; then
  pass "restores the complete release dependency graph from trusted main"
else
  fail "restores the complete release dependency graph from trusted main" \
    "expected main-owned workspace manifests and install inputs with PR-only importers removed"
fi

# The context step backs off between retries; real delays would add ~9s per error case.
export RETRY_BACKOFF_SECONDS=0

mkdir "$TMP/bin"
cat > "$TMP/bin/sleep" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "$TMP/bin/sleep"
cat > "$TMP/bin/gh" <<'EOF'
#!/usr/bin/env bash
set -u
if [ "$2" = "--paginate" ] && [[ "$3" == *"/pulls?state=open"* ]]; then
  echo called >> "${MOCK_LIST_CALLS:-/dev/null}"
  jq -c "$5" "$MOCK_OPEN_PRS_FILE"
elif [[ "$2" == *"/pulls/"* ]]; then
  echo called >> "${MOCK_PULL_CALLS:-/dev/null}"
  if [ "${MOCK_PULL_ERROR:-0}" = "1" ]; then exit 1; fi
  if [ -n "${MOCK_PULL_CALLS:-}" ] &&
    [ "$(wc -l < "$MOCK_PULL_CALLS")" -le "${MOCK_PULL_FAILURES:-0}" ]; then exit 1; fi
  if [ "${3:-}" = "--jq" ]; then jq -c "$4" "$MOCK_PR_FILE"; else cat "$MOCK_PR_FILE"; fi
elif [[ "$2" == *"/statuses/"* ]]; then
  echo "$*" >> "${MOCK_STATUS_CALLS:-/dev/null}"
elif [[ "$2" == *"/branches-where-head" ]]; then
  [ "${MOCK_TIPS_ERROR:-0}" = "1" ] && exit 1
  echo "${MOCK_BRANCH_TIPS:-0}"
elif [[ "$2" == *"/compare/"* ]]; then
  echo called >> "$MOCK_COMPARE_CALLS"
  if [ "${MOCK_COMPARE_ERROR:-0}" = "1" ]; then exit 1; fi
  cat "$MOCK_COMPARE_FILE"
else
  exit 2
fi
EOF
chmod +x "$TMP/bin/gh"
cat > "$TMP/bin/git" <<EOF
#!/usr/bin/env bash
if [ "\$1" = "ls-remote" ]; then
  [ "\${MOCK_LSREMOTE_ERROR:-0}" = "1" ] && exit 1
  printf '%s\trefs/pull/400/head\n' "\$MOCK_LSREMOTE_SHA"
  exit 0
fi
exec $(command -v git) "\$@"
EOF
chmod +x "$TMP/bin/git"
cat > "$TMP/bin/pnpm" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
[ "$1" = "version-packages" ]
rm .changeset/consumed-change.md
for file in \
  packages/core/CHANGELOG.md packages/core/package.json \
  packages/ui/CHANGELOG.md packages/ui/package.json; do
  printf 'generated\n' > "$file"
done
if [ -f CHANGELOG.md ]; then
  printf 'generated root\n' > CHANGELOG.md
fi
EOF
chmod +x "$TMP/bin/pnpm"

HEAD_SHA=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
BASE_SHA=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
RECOVERED_SHA=cccccccccccccccccccccccccccccccccccccccc
VALID_PR=$(jq -n \
  --arg head "$HEAD_SHA" --arg base "$BASE_SHA" \
  '{
    head: {sha: $head, ref: "changeset-release/main", repo: {full_name: "youversion/platform-sdk-reactnative-expo"}},
    base: {sha: $base, ref: "main", repo: {full_name: "youversion/platform-sdk-reactnative-expo"}},
    user: {login: "github-actions[bot]", id: 41898282, type: "Bot"}
  }')
VALID_COMPARE=$(jq -n --arg base "$BASE_SHA" '{
  base_commit: {sha: $base},
  files: [
    {filename: ".changeset/consumed-change.md", status: "removed"},
    {filename: "packages/core/CHANGELOG.md", status: "modified"},
    {filename: "packages/core/package.json", status: "modified"},
    {filename: "packages/ui/CHANGELOG.md", status: "modified"},
    {filename: "packages/ui/package.json", status: "modified"},
    {filename: "CHANGELOG.md", status: "modified"}
  ]
}')

run_context_case() {
  local name="$1" expected_release_pr="$2" expected_candidate="$3" pr_json="$4" compare_json="$5"
  local output="$TMP/output" pr_file="$TMP/pr.json" compare_file="$TMP/compare.json"
  : > "$output"
  : > "$TMP/compare-calls"
  : > "$TMP/pull-calls"
  printf '%s\n' "$pr_json" > "$pr_file"
  printf '%s\n' "$compare_json" > "$compare_file"
  if PATH="$TMP/bin:$PATH" \
    PR_NUMBER=400 \
    REPOSITORY=youversion/platform-sdk-reactnative-expo STATUS_CONTEXT=major-release-signoff \
    GITHUB_OUTPUT="$output" MOCK_PR_FILE="$pr_file" MOCK_COMPARE_FILE="$compare_file" \
    MOCK_COMPARE_CALLS="$TMP/compare-calls" MOCK_PULL_CALLS="$TMP/pull-calls" bash "$TMP/context.sh" >/dev/null 2>&1 &&
    grep -Fxq "generated_release_pr=$expected_release_pr" "$output" &&
    grep -Fxq "generated_candidate=$expected_candidate" "$output"; then
    pass "$name"
  else
    fail "$name" "expected generated_release_pr=$expected_release_pr and generated_candidate=$expected_candidate; output: $(tr '\n' ' ' < "$output")"
  fi
}

run_context_error_case() {
  local name="$1" expected_result="$2" expected_release_pr="$3" expected_candidate="$4" error_var="$5"
  local output="$TMP/output"
  : > "$output"
  : > "$TMP/compare-calls"
  : > "$TMP/pull-calls"
  printf '%s\n' "$VALID_PR" > "$TMP/pr.json"
  printf '%s\n' "$VALID_COMPARE" > "$TMP/compare.json"
  if env PATH="$TMP/bin:$PATH" \
    PR_NUMBER=400 REPOSITORY=youversion/platform-sdk-reactnative-expo STATUS_CONTEXT=major-release-signoff \
    GITHUB_OUTPUT="$output" MOCK_PR_FILE="$TMP/pr.json" MOCK_COMPARE_FILE="$TMP/compare.json" \
    MOCK_COMPARE_CALLS="$TMP/compare-calls" MOCK_PULL_CALLS="$TMP/pull-calls" "$error_var"=1 \
    bash "$TMP/context.sh" >/dev/null 2>&1; then
    result=success
  else
    result=failure
  fi
  if [ "$result" = "$expected_result" ] &&
    { [ "$expected_result" = "failure" ] || { \
      grep -Fxq "generated_release_pr=$expected_release_pr" "$output" &&
      grep -Fxq "generated_candidate=$expected_candidate" "$output"; }; }; then
    pass "$name"
  else
    fail "$name" "expected $expected_result with generated_release_pr=$expected_release_pr and generated_candidate=$expected_candidate; got $result and $(tr '\n' ' ' < "$output")"
  fi
}

run_context_retry_case() {
  local name="$1" pull_failures="$2" expected_result="$3" expected_calls="$4"
  local output="$TMP/output" result calls
  : > "$output"
  : > "$TMP/compare-calls"
  : > "$TMP/pull-calls"
  printf '%s\n' "$VALID_PR" > "$TMP/pr.json"
  printf '%s\n' "$VALID_COMPARE" > "$TMP/compare.json"
  if env PATH="$TMP/bin:$PATH" \
    PR_NUMBER=400 REPOSITORY=youversion/platform-sdk-reactnative-expo STATUS_CONTEXT=major-release-signoff \
    GITHUB_OUTPUT="$output" MOCK_PR_FILE="$TMP/pr.json" MOCK_COMPARE_FILE="$TMP/compare.json" \
    MOCK_COMPARE_CALLS="$TMP/compare-calls" MOCK_PULL_CALLS="$TMP/pull-calls" \
    MOCK_PULL_FAILURES="$pull_failures" \
    bash "$TMP/context.sh" >/dev/null 2>&1; then
    result=success
  else
    result=failure
  fi
  calls=$(wc -l < "$TMP/pull-calls" | tr -d ' ')
  if [ "$result" = "$expected_result" ] && [ "$calls" = "$expected_calls" ]; then
    pass "$name"
  else
    fail "$name" "expected $expected_result after $expected_calls PR API calls; got $result after $calls"
  fi
}

# Asserts the whole request, not just its target. A test that only checks which
# SHA was addressed passes just as happily when the job posts `state=success`,
# which is the one outcome this job exists to prevent.
run_unresolved_case() {
  local name="$1" input_sha="$2" lsremote_error="$3" expected_sha="$4" base_ref="${5:-main}"
  local script="${6:-$TMP/unresolved.sh}" description="${7:-Could not resolve PR context}"
  local statuses="$TMP/status-calls" call result=0
  : > "$statuses"
  env PATH="$TMP/bin:$PATH" \
    PR_NUMBER=400 HEAD_SHA="$input_sha" BASE_REF="$base_ref" \
    REPOSITORY=youversion/platform-sdk-reactnative-expo STATUS_CONTEXT=major-release-signoff \
    RUN_URL=https://example.invalid/run GH_TOKEN=token \
    MOCK_STATUS_CALLS="$statuses" MOCK_LSREMOTE_SHA="$RECOVERED_SHA" \
    MOCK_LSREMOTE_ERROR="$lsremote_error" \
    bash "$script" >/dev/null 2>&1 || result=$?
  call=$(cat "$statuses")

  if [ -z "$expected_sha" ]; then
    if [ ! -s "$statuses" ] && [ "$result" -ne 0 ]; then
      pass "$name"
    else
      fail "$name" "expected no status request and a nonzero exit; got '$call' and exit $result"
    fi
    return
  fi

  local problem=""
  [[ "$call" == *"/statuses/$expected_sha"* ]] || problem="wrong target SHA"
  [[ "$call" == *"state=failure"* ]] || problem="${problem:-status was not failure}"
  [[ "$call" == *"context=${expected_context:-major-release-signoff}"* ]] ||
    problem="${problem:-wrong context}"
  [[ "$call" == *"target_url=https://example.invalid/run"* ]] || problem="${problem:-no target_url}"
  [[ "$call" == *"$description"* ]] || problem="${problem:-no description}"
  [ "$result" -ne 0 ] || problem="${problem:-job exited 0}"

  if [ -z "$problem" ]; then
    pass "$name"
  else
    fail "$name" "$problem; call was '$call' (exit $result)"
  fi
}

# A commit status is keyed on SHA + context and GitHub keeps only the newest per pair, so
# two PRs sharing a head would otherwise trade results: the one targeting a feature branch
# inherits that branch's major and passes, and its green satisfies the one targeting main.
run_status_context_case() {
  local name="$1" base_ref="$2" expected="$3"
  local output="$TMP/output"
  : > "$output"
  : > "$TMP/compare-calls"
  : > "$TMP/pull-calls"
  printf '%s\n' "$(jq --arg b "$base_ref" '.base.ref = $b' <<<"$VALID_PR")" > "$TMP/pr.json"
  printf '%s\n' "$VALID_COMPARE" > "$TMP/compare.json"
  env PATH="$TMP/bin:$PATH" \
    PR_NUMBER=400 \
    REPOSITORY=youversion/platform-sdk-reactnative-expo STATUS_CONTEXT=major-release-signoff \
    GITHUB_OUTPUT="$output" MOCK_PR_FILE="$TMP/pr.json" MOCK_COMPARE_FILE="$TMP/compare.json" \
    MOCK_COMPARE_CALLS="$TMP/compare-calls" MOCK_PULL_CALLS="$TMP/pull-calls" \
    bash "$TMP/context.sh" >/dev/null 2>&1 || true
  if grep -Fxq "status_context=$expected" "$output"; then
    pass "$name"
  else
    fail "$name" "expected status_context=$expected; got $(grep '^status_context=' "$output" || echo none)"
  fi
}

# A retarget leaves the previous base's status standing on the SHA. Hold the context this
# PR is now judged on at pending, so a required check cannot be satisfied by the old answer
# while the new one is still being computed.
run_retarget_hold_case() {
  local name="$1" base_ref="$2" expected_context="$3"
  local statuses="$TMP/status-calls" call
  : > "$statuses"
  env PATH="$TMP/bin:$PATH" \
    HEAD_SHA="$HEAD_SHA" BASE_REF="$base_ref" \
    REPOSITORY=youversion/platform-sdk-reactnative-expo STATUS_CONTEXT=major-release-signoff \
    RUN_URL=https://example.invalid/run GH_TOKEN=token MOCK_STATUS_CALLS="$statuses" \
    bash "$TMP/retarget-hold.sh" >/dev/null 2>&1 || true
  call=$(cat "$statuses")
  local problem=""
  [[ "$call" == *"/statuses/$HEAD_SHA"* ]] || problem="wrong target SHA"
  [[ "$call" == *"state=pending"* ]] || problem="${problem:-status was not pending}"
  [[ "$call" == *"context=$expected_context"* ]] || problem="${problem:-wrong context}"
  if [ -z "$problem" ]; then
    pass "$name"
  else
    fail "$name" "$problem; call was '$call'"
  fi
}

run_retarget_hold_case "a retarget to main holds the required context pending" \
  main major-release-signoff
run_retarget_hold_case "a retarget to a feature base holds only its own context" \
  journey major-release-signoff/journey

run_status_context_case "a main-targeted PR writes the required status context" \
  main major-release-signoff
run_status_context_case "a feature-targeted PR reports beside it, not on it" \
  journey-to-the-shadow-dom major-release-signoff/journey-to-the-shadow-dom

run_context_case "accepts the exact generated release PR and consumed changeset shape" \
  true true "$VALID_PR" "$VALID_COMPARE"

for field in login id type; do
  case "$field" in
    login) altered=$(jq '.user.login = "github-actions"' <<<"$VALID_PR") ;;
    id) altered=$(jq '.user.id = 1' <<<"$VALID_PR") ;;
    type) altered=$(jq '.user.type = "User"' <<<"$VALID_PR") ;;
  esac
  run_context_case "rejects the wrong bot author $field" false false "$altered" "$VALID_COMPARE"
done

run_context_case "rejects the wrong generated-release branch" false false \
  "$(jq '.head.ref = "changeset-release/next"' <<<"$VALID_PR")" "$VALID_COMPARE"
run_context_case "rejects the wrong base branch" false false \
  "$(jq '.base.ref = "develop"' <<<"$VALID_PR")" "$VALID_COMPARE"
run_context_case "rejects a different head repository" false false \
  "$(jq '.head.repo.full_name = "attacker/fork"' <<<"$VALID_PR")" "$VALID_COMPARE"
run_context_case "rejects a different base repository" false false \
  "$(jq '.base.repo.full_name = "attacker/fork"' <<<"$VALID_PR")" "$VALID_COMPARE"

run_context_case "blocks an added changeset input as a generated release PR" true false "$VALID_PR" \
  "$(jq '.files[0].status = "added"' <<<"$VALID_COMPARE")"
run_context_case "blocks a modified changeset input as a generated release PR" true false "$VALID_PR" \
  "$(jq '.files[0].status = "modified"' <<<"$VALID_COMPARE")"
run_context_case "allows extra files only into complete-tree verification" true true "$VALID_PR" \
  "$(jq '.files += [{filename:"packages/core/src/client.ts",status:"modified"}]' <<<"$VALID_COMPARE")"
run_context_case "blocks a comparison for a different base SHA as a generated release PR" true false "$VALID_PR" \
  "$(jq '.base_commit.sha = "cccccccccccccccccccccccccccccccccccccccc"' <<<"$VALID_COMPARE")"
run_context_case "blocks a generated release PR without an immutable base SHA" true false \
  "$(jq '.base.sha = null' <<<"$VALID_PR")" "$VALID_COMPARE"
run_context_case "blocks a comparison without a verifiable file list as a generated release PR" true false "$VALID_PR" \
  "$(jq 'del(.files)' <<<"$VALID_COMPARE")"
run_context_case "blocks a potentially truncated 300-file generated release comparison" true false "$VALID_PR" \
  "$(jq '(300 - (.files | length)) as $pad | .files += [range(0;$pad) | {filename:("file-" + tostring),status:"modified"}]' <<<"$VALID_COMPARE")"
run_context_error_case "comparison API errors retain generated identity and fail the precheck" \
  success true false MOCK_COMPARE_ERROR
run_context_error_case "PR API errors fail the resolver closed" failure false false MOCK_PULL_ERROR

# The retry exists so a blip cannot leave a revoked signoff's status untouched. Assert it
# both recovers and gives up, by call count -- a loop that never retries also "passes" a
# test that only checks the outcome.
run_context_retry_case "transient PR API errors recover on retry" 2 success 3
run_context_retry_case "persistent PR API errors stop after three attempts" 3 failure 3

# The whole point of the unresolved job: a failed context must still land a failing status
# on the head, whichever event triggered it. A comment evaluation is given no SHA, so it
# comes from the git ref instead of the REST call that just failed.
run_unresolved_case "a PR-event head takes the failing status" "$HEAD_SHA" 0 "$HEAD_SHA"
run_unresolved_case "a comment evaluation recovers the head over git" "" 0 "$RECOVERED_SHA"
run_unresolved_case "an unrecoverable head posts no status at all" "" 1 ""
# Two PRs can share a head. A feature-targeted one that cannot resolve its context must not
# write failure to the context the main-targeted one is judged on.
expected_context="major-release-signoff/journey" \
  run_unresolved_case "a feature-targeted failure stays off the required context" \
    "$HEAD_SHA" 0 "$HEAD_SHA" journey

VERIFY_REPO="$TMP/verify-repo"
git init --quiet "$VERIFY_REPO"
git -C "$VERIFY_REPO" config commit.gpgsign false
git -C "$VERIFY_REPO" config user.name test
git -C "$VERIFY_REPO" config user.email test@example.com
mkdir -p "$VERIFY_REPO/.changeset" \
  "$VERIFY_REPO/packages/core" "$VERIFY_REPO/packages/ui"
printf '%s\n' '---' '---' > "$VERIFY_REPO/.changeset/consumed-change.md"
printf 'base root\n' > "$VERIFY_REPO/CHANGELOG.md"
for file in \
  packages/core/CHANGELOG.md packages/core/package.json \
  packages/ui/CHANGELOG.md packages/ui/package.json; do
  printf 'base\n' > "$VERIFY_REPO/$file"
done
git -C "$VERIFY_REPO" add -A
git -C "$VERIFY_REPO" commit --quiet -m base
VERIFY_BASE=$(git -C "$VERIFY_REPO" rev-parse HEAD)
(cd "$VERIFY_REPO" && PATH="$TMP/bin:$PATH" pnpm version-packages)
git -C "$VERIFY_REPO" add -A
git -C "$VERIFY_REPO" commit --quiet -m generated
VERIFY_CANONICAL=$(git -C "$VERIFY_REPO" rev-parse HEAD)
printf 'tampered\n' > "$VERIFY_REPO/packages/core/package.json"
git -C "$VERIFY_REPO" add -A
git -C "$VERIFY_REPO" commit --quiet -m tampered
VERIFY_TAMPERED=$(git -C "$VERIFY_REPO" rev-parse HEAD)
git -C "$VERIFY_REPO" reset --hard --quiet "$VERIFY_CANONICAL"
mkdir -p "$VERIFY_REPO/packages/core/src"
printf 'unrelated source\n' > "$VERIFY_REPO/packages/core/src/client.ts"
git -C "$VERIFY_REPO" add -A
git -C "$VERIFY_REPO" commit --quiet -m extra-source
VERIFY_EXTRA_SOURCE=$(git -C "$VERIFY_REPO" rev-parse HEAD)
git -C "$VERIFY_REPO" remote add origin "$VERIFY_REPO"

run_content_verification_case() {
  local name="$1" expected="$2" head="$3" output="$TMP/verify-output"
  git -C "$VERIFY_REPO" reset --hard --quiet "$VERIFY_BASE"
  : > "$output"
  if (cd "$VERIFY_REPO" && \
    PATH="$TMP/bin:$PATH" HEAD_SHA="$head" GITHUB_OUTPUT="$output" bash "$TMP/verify.sh") \
    >/dev/null 2>&1 && grep -Fxq "verified=$expected" "$output"; then
    pass "$name"
  else
    fail "$name" "expected verified=$expected; output: $(tr '\n' ' ' < "$output")"
  fi
}

run_content_verification_case "accepts base-owned output with a generated root changelog" \
  true "$VERIFY_CANONICAL"
run_content_verification_case "rejects tampered content at an allowed manifest path" \
  false "$VERIFY_TAMPERED"
run_content_verification_case "rejects an unrelated source file after the prefilter" \
  false "$VERIFY_EXTRA_SOURCE"

run_decision_case() {
  local name="$1" expected="$2" generated_release_pr="$3" candidate="$4"
  local verification_result="$5" verified="$6" preview_result="$7" preview_major="$8"
  local output="$TMP/decision-output"
  : > "$output"
  if GENERATED_RELEASE_PR="$generated_release_pr" GENERATED_CANDIDATE="$candidate" \
    GENERATED_RELEASE_RESULT="$verification_result" \
    VERIFIED_GENERATED_RELEASE="$verified" IS_FORK=false PREVIEW_RESULT="$preview_result" \
    PREVIEW_IS_MAJOR="$preview_major" PREVIEW_NEXT=3.0.0 PREVIEW_RELEASE_TYPE=major \
    GITHUB_OUTPUT="$output" bash "$TMP/decision.sh" >/dev/null 2>&1 &&
    grep -Fxq "$expected" "$output"; then
    pass "$name"
  else
    fail "$name" "expected '$expected'; output: $(tr '\n' ' ' < "$output")"
  fi
}

run_decision_case "generated releases require no source-PR major signoff" \
  'is_major=0' true true success true skipped ''
run_decision_case "unverifiable generated release comparisons cannot fall back to preview" \
  'blocked=generated release comparison could not be verified' true false skipped '' success 0
run_decision_case "noncanonical generated release contents fail closed" \
  'blocked=generated release contents did not match base-owned Changesets output' \
  true true success false skipped ''
run_decision_case "failed generated release verification fails closed" \
  'blocked=generated release contents did not match base-owned Changesets output' \
  true true failure '' skipped ''
run_decision_case "ordinary major previews still require signoff" \
  'is_major=1' false false skipped '' success 1
run_decision_case "failed ordinary previews remain blocked, not major" \
  'blocked=release preview did not succeed (failure)' false false skipped '' failure ''

if pnpm exec prettier --check "$WORKFLOW" "$TRIGGER" "$GATE" "$RELEASE" >/dev/null; then
  pass "workflow YAML parses and is formatted"
else
  fail "workflow YAML parses and is formatted" "prettier rejected a signoff workflow"
fi

if awk '/^  resolve:/{f=1} f && /^    name:/{exit} f' "$GATE" |
  grep -Fq "github.event.comment.user.type != 'Bot'"; then
  pass "bot comments never reach the evaluation concurrency group"
else
  fail "bot comments never reach the evaluation concurrency group" "resolve does not skip bot comments"
fi

# The trust boundary itself (YPE-6015). A pull_request run executes the PR's copy of its
# workflow, so the file on that trigger must hold no scopes and the evaluation must only be
# reachable from workflow_run and issue_comment, which always run main's copy.
if grep -q '^permissions: {}$' "$TRIGGER" && ! grep -qE '^ +(statuses|pull-requests|contents):' "$TRIGGER" \
  && ! grep -q 'uses: ./' "$TRIGGER"; then
  pass "the pull_request trigger holds no scopes and evaluates nothing"
else
  fail "the pull_request trigger holds no scopes and evaluates nothing" \
    "a PR could rewrite whatever this file runs and keep the scopes it declares"
fi
if ! grep -qE '^  (pull_request|pull_request_target):' "$WORKFLOW" "$GATE" "$RELEASE" \
  && grep -q '^  workflow_call:' "$WORKFLOW" \
  && grep -q 'uses: ./.github/workflows/major-release-signoff.yml' "$GATE" \
  && grep -q 'uses: ./.github/workflows/major-release-signoff.yml' "$RELEASE"; then
  pass "status writers only run from the default branch"
else
  fail "status writers only run from the default branch" \
    "the evaluation is reachable from a PR-authored workflow run"
fi

# GITHUB_TOKEN-authored Version Packages PRs never emit workflow_run, even after a
# maintainer approves the waiting pull_request trigger. Release has to evaluate the
# PR it just opened in the same trusted run, or the required signoff check hangs
# until a human closes and reopens the PR.
callers=$(grep -l 'uses: \./.github/workflows/major-release-signoff.yml' \
  "$ROOT"/.github/workflows/*.yml | sort)
expected=$(printf '%s\n' "$GATE" "$RELEASE" | sort)
if [ "$callers" = "$expected" ] \
  && grep -q 'pull_request_number: \${{ steps.changesets.outputs.pullRequestNumber }}' "$RELEASE" \
  && grep -q 'pr_number: \${{ fromJSON(needs.release.outputs.pull_request_number) }}' "$RELEASE" \
  && grep -q 'group: major-release-signoff-\${{ needs.release.outputs.pull_request_number }}' "$RELEASE"; then
  pass "Release evaluates the Version Packages PR it just opened"
else
  fail "Release evaluates the Version Packages PR it just opened" \
    "the Version Packages PR would hang on major-release-signoff until close/reopen"
fi
if grep -q "if: needs.release.outputs.pull_request_number != ''" "$RELEASE"; then
  pass "Release skips signoff evaluation when there is no Version Packages PR"
else
  fail "Release skips signoff evaluation when there is no Version Packages PR" \
    "a publish run would call fromJSON on an empty pull request number"
fi
if ! grep -qE '^[[:space:]]+(head_sha|base_ref):' "$RELEASE"; then
  pass "Release looks up the Version Packages PR head instead of posting on github.sha"
else
  fail "Release looks up the Version Packages PR head instead of posting on github.sha" \
    "passing head_sha from Release would post the required check on the wrong commit"
fi
if grep -q 'fail_on_pending: false' "$RELEASE"; then
  pass "Release does not fail when the Version Packages PR is awaiting signoff"
else
  fail "Release does not fail when the Version Packages PR is awaiting signoff" \
    "a major waiting on signoff would paint main's Release run red"
fi

# The gate decides which PRs to evaluate from the API, never from the trigger run.
run_resolve_case() {
  local name="$1" event="$2" open_prs="$3" expected="$4" expected_list_calls="$5"
  local output="$TMP/output" calls="$TMP/list-calls" got
  shift 5
  : > "$output"
  : > "$calls"
  printf '%s\n' "$open_prs" > "$TMP/open-prs.json"
  env PATH="$TMP/bin:$PATH" "$@" \
    EVENT_NAME="$event" HEAD_SHA="$HEAD_SHA" ISSUE_NUMBER=400 \
    REPOSITORY=youversion/platform-sdk-reactnative-expo GH_TOKEN=token GITHUB_OUTPUT="$output" \
    MOCK_OPEN_PRS_FILE="$TMP/open-prs.json" MOCK_LIST_CALLS="$calls" \
    bash "$TMP/resolve.sh" >/dev/null 2>&1 || true
  got=$(sed -n 's/^prs=//p' "$output")
  if jq -e --argjson want "$expected" '. == $want' <<<"${got:-null}" >/dev/null 2>&1 &&
    [ "$(wc -l < "$calls" | tr -d ' ')" = "$expected_list_calls" ]; then
    pass "$name"
  else
    fail "$name" "expected $expected with $expected_list_calls list call(s); got '${got}' with $(wc -l < "$calls" | tr -d ' ')"
  fi
}

open_pr() {
  jq -cn --argjson n "$1" --arg sha "$2" --arg base "$3" --arg repo "$4" \
    '{number: $n, head: {sha: $sha, repo: {full_name: $repo}}, base: {ref: $base}}'
}
SAME_REPO=youversion/platform-sdk-reactnative-expo
OTHER_SHA=$(printf '%040d' 7)

run_resolve_case "a push evaluates the PR whose head it is" workflow_run \
  "[$(open_pr 400 "$HEAD_SHA" main "$SAME_REPO"), $(open_pr 401 "$OTHER_SHA" main "$SAME_REPO")]" \
  "[{\"number\":400,\"head_sha\":\"$HEAD_SHA\",\"base_ref\":\"main\"}]" 1
run_resolve_case "PRs sharing a head are each evaluated against their own base" workflow_run \
  "[$(open_pr 400 "$HEAD_SHA" main "$SAME_REPO"), $(open_pr 402 "$HEAD_SHA" journey "$SAME_REPO")]" \
  "[{\"number\":400,\"head_sha\":\"$HEAD_SHA\",\"base_ref\":\"main\"},{\"number\":402,\"head_sha\":\"$HEAD_SHA\",\"base_ref\":\"journey\"}]" 1
run_resolve_case "a fork PR is found by its head SHA" workflow_run \
  "[$(open_pr 403 "$HEAD_SHA" main someone/fork)]" \
  "[{\"number\":403,\"head_sha\":\"$HEAD_SHA\",\"base_ref\":\"main\"}]" 1
run_resolve_case "a run superseded by a newer push evaluates nothing" workflow_run \
  "[$(open_pr 400 "$OTHER_SHA" main "$SAME_REPO")]" "[]" 1
run_resolve_case "a comment evaluates its own PR without trusting a head" issue_comment \
  "[]" '[{"number":400,"head_sha":"","base_ref":""}]' 0 MOCK_PULL_ERROR=1
# Every PR at a SHA shares its status, so a fork at a branch tip here must not write it.
run_resolve_case "a fork at the tip of a branch here is left to that branch's PR" workflow_run \
  "[$(open_pr 400 "$HEAD_SHA" main "$SAME_REPO"), $(open_pr 403 "$HEAD_SHA" main someone/fork)]" \
  "[{\"number\":400,\"head_sha\":\"$HEAD_SHA\",\"base_ref\":\"main\"}]" 1 MOCK_BRANCH_TIPS=1
run_resolve_case "a fork that cannot be checked is still evaluated" workflow_run \
  "[$(open_pr 403 "$HEAD_SHA" main someone/fork)]" \
  "[{\"number\":403,\"head_sha\":\"$HEAD_SHA\",\"base_ref\":\"main\"}]" 1 MOCK_TIPS_ERROR=1
printf '%s\n' "$(open_pr 403 "$HEAD_SHA" main someone/fork)" > "$TMP/fork-pr.json"
run_resolve_case "a comment on a fork at a branch tip here evaluates nothing" issue_comment \
  "[]" "[]" 0 MOCK_PR_FILE="$TMP/fork-pr.json" MOCK_BRANCH_TIPS=1
printf '%s\n' "$(open_pr 400 "$HEAD_SHA" main "$SAME_REPO")" > "$TMP/same-repo-pr.json"
run_resolve_case "a comment on a same-repo PR at a branch tip is evaluated" issue_comment \
  "[]" '[{"number":400,"head_sha":"","base_ref":""}]' 0 \
  MOCK_PR_FILE="$TMP/same-repo-pr.json" MOCK_BRANCH_TIPS=1

# A failed resolve evaluates nothing, so the pushed SHA has to be failed directly.
extract_step "Post a failing status on the pushed commit" "$GATE" > "$TMP/resolve-failed.sh"
run_unresolved_case "a failed resolve fails the required context on the pushed SHA" \
  "$HEAD_SHA" 0 "$HEAD_SHA" main "$TMP/resolve-failed.sh" "Could not find the PRs at this commit"

if grep -Fq \
  "needs.context.outputs.generated_release_pr != 'true'" \
  "$WORKFLOW"; then
  pass "generated release identity always stays out of the ordinary preview"
else
  fail "generated release identity always stays out of the ordinary preview" "preview does not use generated release identity"
fi

PREVIEW_REMOTE="$TMP/preview-remote.git"
PREVIEW_REPO="$TMP/preview-repo"
git init --quiet --bare "$PREVIEW_REMOTE"
git init --quiet "$PREVIEW_REPO"
git -C "$PREVIEW_REPO" config commit.gpgsign false
git -C "$PREVIEW_REPO" config user.name test
git -C "$PREVIEW_REPO" config user.email test@example.com
git -C "$PREVIEW_REPO" remote add origin "$PREVIEW_REMOTE"
mkdir -p "$PREVIEW_REPO/scripts" "$PREVIEW_REPO/.changeset" \
  "$PREVIEW_REPO/packages/core" "$PREVIEW_REPO/packages/ui"
cp "$ROOT/scripts/preview-release.mjs" "$PREVIEW_REPO/scripts/preview-release.mjs"
cp "$ROOT/scripts/changeset-eligibility.mjs" "$PREVIEW_REPO/scripts/changeset-eligibility.mjs"
cp "$ROOT/scripts/signoff-token.mjs" "$PREVIEW_REPO/scripts/signoff-token.mjs"
cp "$ROOT/.changeset/config.json" "$PREVIEW_REPO/.changeset/config.json"
cat > "$PREVIEW_REPO/package.json" <<'EOF'
{"name":"preview-fixture","private":true,"packageManager":"pnpm@11.10.0"}
EOF
cat > "$PREVIEW_REPO/pnpm-workspace.yaml" <<'EOF'
packages:
  - "packages/*"
EOF
for package in core ui; do
  case "$package" in
    core) name='@youversion/platform-react-native-expo-core' ;;
    ui) name='@youversion/platform-react-native-expo-ui' ;;
  esac
  printf '{"name":"%s","version":"1.0.0"}\n' "$name" > "$PREVIEW_REPO/packages/$package/package.json"
done
git -C "$PREVIEW_REPO" add -A
git -C "$PREVIEW_REPO" commit --quiet -m main
git -C "$PREVIEW_REPO" branch -M main
git -C "$PREVIEW_REPO" push --quiet origin main

git -C "$PREVIEW_REPO" switch --quiet -c target
cat > "$PREVIEW_REPO/.changeset/target-major.md" <<'EOF'
---
"@youversion/platform-react-native-expo-core": major
---

Major change inherited from the target branch.
EOF
git -C "$PREVIEW_REPO" add -A
git -C "$PREVIEW_REPO" commit --quiet -m 'target major'
git -C "$PREVIEW_REPO" push --quiet origin target
PREVIEW_BASE_SHA=$(git -C "$PREVIEW_REPO" rev-parse HEAD)

git -C "$PREVIEW_REPO" switch --quiet -c pr
printf 'non-major PR change\n' > "$PREVIEW_REPO/README.md"
git -C "$PREVIEW_REPO" add README.md
git -C "$PREVIEW_REPO" commit --quiet -m 'non-major PR change'
git -C "$PREVIEW_REPO" push --quiet origin pr
ln -s "$ROOT/node_modules" "$PREVIEW_REPO/node_modules"
PREVIEW_BIN="$TMP/preview-bin"
mkdir "$PREVIEW_BIN"
cat > "$PREVIEW_BIN/pnpm" <<EOF
#!/usr/bin/env bash
set -euo pipefail
[ "\$1" = exec ] && [ "\$2" = changeset ] && [ "\$3" = status ]
output=\${4#--output=}
printf '%s\n' \
  '{"releases":[{"name":"@youversion/platform-react-native-expo-core","type":"major","oldVersion":"1.0.0","newVersion":"2.0.0"}]}' \
  > "\$output"
EOF
chmod +x "$PREVIEW_BIN/pnpm"

run_preview_case() {
  local name="$1" expected_introduced="$2" expected_output="$3"
  local output="$TMP/preview-output"
  local error="$TMP/preview-error"
  local preview="$PREVIEW_REPO/preview.json"
  local head_sha
  head_sha=$(git -C "$PREVIEW_REPO" rev-parse HEAD)
  : > "$output"
  rm -f "$preview"
  if (cd "$PREVIEW_REPO" && \
    PATH="$PREVIEW_BIN:$PATH" BASE_SHA="$PREVIEW_BASE_SHA" HEAD_SHA="$head_sha" \
    GITHUB_OUTPUT="$output" \
    bash "$TMP/preview.sh") >/dev/null 2> "$error" &&
    jq -e ".introduced_major == $expected_introduced" "$preview" >/dev/null &&
    grep -Fxq "is_major=$expected_output" "$output"; then
    pass "$name"
  else
    fail "$name" \
      "expected introduced_major=$expected_introduced and is_major=$expected_output; preview: $(cat "$preview" 2>/dev/null || true); output: $(tr '\n' ' ' < "$output"); error: $(tr '\n' ' ' < "$error")"
  fi
}

run_preview_case "stacked PRs ignore a major inherited from their target branch" false 0

cat > "$PREVIEW_REPO/.changeset/pr-major.md" <<'EOF'
---
"@youversion/platform-react-native-expo-ui": major
---

Major change introduced by the pull request.
EOF
git -C "$PREVIEW_REPO" add .changeset/pr-major.md
git -C "$PREVIEW_REPO" commit --quiet -m 'PR major'
git -C "$PREVIEW_REPO" push --quiet origin pr
run_preview_case "stacked PRs require signoff for a newly introduced major" true 1

# Changesets skips a dotfile, so a major sitting in `.changeset/.hidden.md` is not in the
# base release at all. Renaming it onto an eligible name introduces that major for the
# first time. Reading the old path for comparison would find the same major there and
# dismiss it as pre-existing, so the rename slips past the gate.
cat > "$PREVIEW_REPO/.changeset/.hidden.md" <<'EOF'
---
"@youversion/platform-react-native-expo-ui": major
---

Parked, and invisible to Changesets while it is a dotfile.
EOF
git -C "$PREVIEW_REPO" add .changeset/.hidden.md
git -C "$PREVIEW_REPO" commit --quiet -m 'park a major in an ignored changeset'
git -C "$PREVIEW_REPO" push --quiet origin pr
PREVIEW_BASE_SHA=$(git -C "$PREVIEW_REPO" rev-parse HEAD)
git -C "$PREVIEW_REPO" mv .changeset/.hidden.md .changeset/now-visible.md
git -C "$PREVIEW_REPO" commit --quiet -m 'rename the ignored changeset onto an eligible name'
git -C "$PREVIEW_REPO" push --quiet origin pr
run_preview_case "renaming an ignored changeset onto an eligible name needs signoff" true 1

# Changesets reads a legacy directory changeset, and filters those only on isDirectory(),
# so a dot-named one is read like any other. A major declared this way has to be seen.
PREVIEW_BASE_SHA=$(git -C "$PREVIEW_REPO" rev-parse HEAD)
mkdir -p "$PREVIEW_REPO/.changeset/.breaking"
printf 'Breaking, declared in a dot-named legacy directory.\n' \
  > "$PREVIEW_REPO/.changeset/.breaking/changes.md"
printf '{"releases":[{"name":"@youversion/platform-react-native-expo-ui","type":"major"}],"dependents":[]}\n' \
  > "$PREVIEW_REPO/.changeset/.breaking/changes.json"
git -C "$PREVIEW_REPO" add -A .changeset
git -C "$PREVIEW_REPO" commit --quiet -m 'legacy major in a dot-named directory'
git -C "$PREVIEW_REPO" push --quiet origin pr
run_preview_case "a legacy major in a dot-named directory needs signoff" true 1

# And the other direction: a legacy changeset declaring minor must not demand signoff.
PREVIEW_BASE_SHA=$(git -C "$PREVIEW_REPO" rev-parse HEAD)
mkdir -p "$PREVIEW_REPO/.changeset/legacy-minor"
printf 'A feature, declared in the legacy directory format.\n' \
  > "$PREVIEW_REPO/.changeset/legacy-minor/changes.md"
printf '{"releases":[{"name":"@youversion/platform-react-native-expo-ui","type":"minor"}],"dependents":[]}\n' \
  > "$PREVIEW_REPO/.changeset/legacy-minor/changes.json"
git -C "$PREVIEW_REPO" add -A .changeset
git -C "$PREVIEW_REPO" commit --quiet -m 'legacy minor'
git -C "$PREVIEW_REPO" push --quiet origin pr
run_preview_case "a legacy minor does not demand signoff" false 0

# Changesets keeps the highest bump per package, so a releases array naming one package
# major and then minor is a major. Assigning as we iterate would keep the minor.
PREVIEW_BASE_SHA=$(git -C "$PREVIEW_REPO" rev-parse HEAD)
mkdir -p "$PREVIEW_REPO/.changeset/legacy-highest"
printf 'Declared twice, highest wins.\n' \
  > "$PREVIEW_REPO/.changeset/legacy-highest/changes.md"
printf '{"releases":[{"name":"@youversion/platform-react-native-expo-ui","type":"major"},{"name":"@youversion/platform-react-native-expo-ui","type":"minor"}],"dependents":[]}\n' \
  > "$PREVIEW_REPO/.changeset/legacy-highest/changes.json"
git -C "$PREVIEW_REPO" add -A .changeset
git -C "$PREVIEW_REPO" commit --quiet -m 'legacy major then minor for one package'
git -C "$PREVIEW_REPO" push --quiet origin pr
run_preview_case "a legacy major listed beside a minor still needs signoff" true 1

# A directory holding only changes.json is not a changeset to Changesets, which reads both
# files together. Adding the missing summary makes its major visible for the first time.
mkdir -p "$PREVIEW_REPO/.changeset/legacy-summary-later"
printf '{"releases":[{"name":"@youversion/platform-react-native-expo-ui","type":"major"}],"dependents":[]}\n' \
  > "$PREVIEW_REPO/.changeset/legacy-summary-later/changes.json"
git -C "$PREVIEW_REPO" add -A .changeset
git -C "$PREVIEW_REPO" commit --quiet -m 'legacy changeset missing its summary'
git -C "$PREVIEW_REPO" push --quiet origin pr
PREVIEW_BASE_SHA=$(git -C "$PREVIEW_REPO" rev-parse HEAD)
printf 'The summary that makes the directory readable.\n' \
  > "$PREVIEW_REPO/.changeset/legacy-summary-later/changes.md"
git -C "$PREVIEW_REPO" add -A .changeset
git -C "$PREVIEW_REPO" commit --quiet -m 'add the missing summary'
git -C "$PREVIEW_REPO" push --quiet origin pr
run_preview_case "adding a summary that makes a legacy major readable needs signoff" true 1

# Renaming a legacy directory that already declared its major adds no release intent.
# Comparing against the new name would find nothing at base and read it as newly introduced.
PREVIEW_BASE_SHA=$(git -C "$PREVIEW_REPO" rev-parse HEAD)
git -C "$PREVIEW_REPO" mv .changeset/legacy-summary-later .changeset/legacy-renamed
git -C "$PREVIEW_REPO" commit --quiet -m 'rename a legacy changeset directory'
git -C "$PREVIEW_REPO" push --quiet origin pr
run_preview_case "renaming a legacy directory adds no new major" false 0

# `none` is a real Changesets level. Omitting it from the rank table made its rank
# undefined, and `major > undefined` is false, so a `none` ahead of a `major` for the same
# package kept the `none` and the major never reached the gate.
PREVIEW_BASE_SHA=$(git -C "$PREVIEW_REPO" rev-parse HEAD)
mkdir -p "$PREVIEW_REPO/.changeset/legacy-none-then-major"
printf 'Declared none, then major, for the same package.\n' \
  > "$PREVIEW_REPO/.changeset/legacy-none-then-major/changes.md"
printf '{"releases":[{"name":"@youversion/platform-react-native-expo-ui","type":"none"},{"name":"@youversion/platform-react-native-expo-ui","type":"major"}],"dependents":[]}\n' \
  > "$PREVIEW_REPO/.changeset/legacy-none-then-major/changes.json"
git -C "$PREVIEW_REPO" add -A .changeset
git -C "$PREVIEW_REPO" commit --quiet -m 'legacy none then major'
git -C "$PREVIEW_REPO" push --quiet origin pr
run_preview_case "a legacy none ahead of a major still needs signoff" true 1

# And `none` on its own has to be ranked, not rejected. Without it in the table its rank is
# undefined, the fold throws, and the fail-closed path demands a signoff for a changeset
# that releases nothing.
PREVIEW_BASE_SHA=$(git -C "$PREVIEW_REPO" rev-parse HEAD)
mkdir -p "$PREVIEW_REPO/.changeset/legacy-none-only"
printf 'Releases nothing.\n' > "$PREVIEW_REPO/.changeset/legacy-none-only/changes.md"
printf '{"releases":[{"name":"@youversion/platform-react-native-expo-ui","type":"none"}],"dependents":[]}\n' \
  > "$PREVIEW_REPO/.changeset/legacy-none-only/changes.json"
git -C "$PREVIEW_REPO" add -A .changeset
git -C "$PREVIEW_REPO" commit --quiet -m 'legacy none only'
git -C "$PREVIEW_REPO" push --quiet origin pr
run_preview_case "a legacy none on its own needs no signoff" false 0

# A level we cannot rank is a level we cannot evaluate, so it fails closed rather than
# being dropped.
PREVIEW_BASE_SHA=$(git -C "$PREVIEW_REPO" rev-parse HEAD)
mkdir -p "$PREVIEW_REPO/.changeset/legacy-unsupported"
printf 'An invented release level.\n' \
  > "$PREVIEW_REPO/.changeset/legacy-unsupported/changes.md"
printf '{"releases":[{"name":"@youversion/platform-react-native-expo-ui","type":"colossal"}],"dependents":[]}\n' \
  > "$PREVIEW_REPO/.changeset/legacy-unsupported/changes.json"
git -C "$PREVIEW_REPO" add -A .changeset
git -C "$PREVIEW_REPO" commit --quiet -m 'legacy changeset with an unsupported level'
git -C "$PREVIEW_REPO" push --quiet origin pr
run_preview_case "an unrankable legacy level fails closed" true 1

if grep -Fq 'Generated release PR; major signoff is enforced on source PRs.' "$WORKFLOW"; then
  pass "generated releases publish an explicit lifecycle-aware success"
else
  fail "generated releases publish an explicit lifecycle-aware success" "status wording is missing"
fi

if awk '/^  context_unresolved:/{f=1} f && /^    if:/{print; exit}' "$WORKFLOW" |
  grep -Fq "event_name"; then
  fail "an unresolved context fails the status on every event" \
    "context_unresolved is gated to a subset of events, so a revocation can leave a stale success"
else
  pass "an unresolved context fails the status on every event"
fi

if grep -qF 'scripts/preview-release.mjs scripts/changeset-eligibility.mjs scripts/signoff-token.mjs' "$WORKFLOW"; then
  pass "the eligibility module is restored from main alongside the detector"
else
  fail "the eligibility module is restored from main alongside the detector" \
    "a PR-supplied copy of the changeset eligibility rule could hide its own major"
fi

if awk '/^  pull_request:/{f=1} f&&/types:/{print;exit}' "$TRIGGER" | grep -q "edited"; then
  pass "a retargeted PR is re-evaluated"
else
  fail "a retargeted PR is re-evaluated" \
    "pull_request.edited is not subscribed, so a green result from a feature base survives a retarget to main"
fi

# The hold has to be the first step of `context`, before the resolver. As its own job it
# needed a `needs` edge to avoid racing the evaluation, and that edge propagated its skip to
# `preview` on ordinary events, so the gate reported unknown impact on every normal push.
hold_line=$(grep -n 'name: Mark the status pending' "$WORKFLOW" | cut -d: -f1)
resolve_line=$(grep -n 'name: Resolve PR context' "$WORKFLOW" | tail -1 | cut -d: -f1)
if [ -n "$hold_line" ] && [ -n "$resolve_line" ] && [ "$hold_line" -lt "$resolve_line" ]; then
  pass "the retarget hold runs before the context resolver, in the same job"
else
  fail "the retarget hold runs before the context resolver, in the same job" \
    "a stale success from the previous base stands during re-evaluation, or a cross-job edge skips preview"
fi

if ! grep -q 'invalidate_on_retarget' "$WORKFLOW"; then
  pass "no cross-job dependency reintroduces the skip propagation"
else
  fail "no cross-job dependency reintroduces the skip propagation" \
    "a separate hold job needs an edge that skips preview on ordinary events"
fi

# --- signoff is pinned to the release, not the commit (YPE-6067) ---------------

if grep -q 'TOKEN_RE="(\^|\[\^0-9A-Za-z\])\${SIGNOFF_TOKEN}' "$WORKFLOW" \
  && ! grep -q 'SHA_RE=' "$WORKFLOW"; then
  pass "the signoff matches the release token, not the head SHA"
else
  fail "the signoff matches the release token, not the head SHA" \
    "matching on HEAD_SHA voids a valid signoff on every push"
fi

if grep -q 'SIGNOFF_TOKEN" =~ \^\[0-9a-f\]{16}\$' "$WORKFLOW"; then
  pass "a malformed release token fails closed"
else
  fail "a malformed release token fails closed" \
    "an empty token would degenerate the matcher into one that matches almost any comment"
fi

if grep -q 'echo "v\$NEXT_VERSION \$SIGNOFF_TOKEN' "$WORKFLOW" \
  && ! grep -q 'echo "v\$NEXT_VERSION \$HEAD_SHA' "$WORKFLOW"; then
  pass "the copy-paste block names the token the matcher looks for"
else
  fail "the copy-paste block names the token the matcher looks for" \
    "instructions that name a different value than the matcher are unfollowable"
fi

if grep -q 'signoff_token: \${{ steps.preview.outputs.signoff_token }}' "$WORKFLOW" \
  && grep -q 'SIGNOFF_TOKEN: \${{ needs.preview.outputs.signoff_token }}' "$WORKFLOW"; then
  pass "the token reaches the signoff and comment steps from the preview job"
else
  fail "the token reaches the signoff and comment steps from the preview job" \
    "an unset SIGNOFF_TOKEN is caught by the guard, but only after the job has already run"
fi

# The gate reads `.signoff_token` out of preview.json. If the preview stops emitting it the
# guard rejects an empty token and every major PR blocks, which is how this shipped the first
# time: four assertions about the workflow's text all passed while the key was never written.
PREVIEW_SRC="$ROOT/scripts/preview-release.mjs"
if grep -q "signoff_token: signoffToken(" "$PREVIEW_SRC" \
  && grep -q "jq -r '.signoff_token // empty' preview.json" "$WORKFLOW"; then
  pass "the preview emits the token under the key the gate reads"
else
  fail "the preview emits the token under the key the gate reads" \
    "an unemitted or renamed key blocks every major PR behind an empty-token guard"
fi

printf '\n%d passed, %d failed\n' "$passes" "$failures"
[[ "$failures" -eq 0 ]]
