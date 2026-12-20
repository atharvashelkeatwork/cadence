#!/usr/bin/env bash
set -euo pipefail

MAX_BEATS="${MAX_BEATS:-15}"
PRIMARY_MODEL="${PRIMARY_MODEL:-opencode/subq-savant-1.4-free}"
FALLBACK_MODEL="${FALLBACK_MODEL:-opencode/big-pickle}"
ACTIVE_MODEL="$PRIMARY_MODEL"
LOG_DIR=".loop-logs"
mkdir -p "$LOG_DIR"
chmod +x scripts/verify.sh

RUN_FLAGS=()
HELP_OUT="$(opencode run --help 2>&1 || true)"
if echo "$HELP_OUT" | grep -q -- "--auto"; then
  RUN_FLAGS+=(--auto)
elif echo "$HELP_OUT" | grep -q -- "--dangerously-skip-permissions"; then
  RUN_FLAGS+=(--dangerously-skip-permissions)
fi
if echo "$HELP_OUT" | grep -q -- "--archived"; then
  RUN_FLAGS+=(--archived)
fi

BEAT_PROMPT='You are running as an autonomous Loop Engineering worker.
1. Read AGENTS.md, SPEC.md, DESIGN.md, STATE.md (and GUIDANCE.md if it exists).
2. Complete ONLY the CURRENT_MILESTONE (or fix failures from the previous beat).
3. Run ./scripts/verify.sh and iterate until it passes.
4. Update STATE.md with completed work, modified files, verify.sh output summary, and next milestone.
5. Write a detailed multi-line Conventional Commit message to .loop-commit-msg explaining context, key changes, and verification.
6. Only set "STATUS: COMPLETE" in STATE.md after ALL milestones M1-M4 are finished and "./scripts/verify.sh --final" passes.'

run_beat() {
  local model="$1" log_file="$2"
  local cmd=(opencode run "${RUN_FLAGS[@]}" --model "$model" --file AGENTS.md --file SPEC.md --file DESIGN.md --file STATE.md)
  [ -f "GUIDANCE.md" ] && cmd+=(--file GUIDANCE.md)
  cmd+=("$BEAT_PROMPT")
  set +e
  "${cmd[@]}" 2>&1 | tee "$log_file"
  local status=${PIPESTATUS[0]}
  set -e
  return "$status"
}

is_quota_or_limit_error() {
  grep -qiE "(rate[- ]?limit|too many requests|http 429|\b429\b|daily.*limit|free messages|quota|exhausted|usage limit|limit reached|overloaded)" "$1"
}

commit_beat() {
  local fallback_title="$1"
  git add -A
  git diff --cached --quiet && return 0
  if [ -s ".loop-commit-msg" ]; then
    git commit -F .loop-commit-msg
    rm -f .loop-commit-msg
  else
    git commit -m "$fallback_title" -m "Verified loop checkpoint via $ACTIVE_MODEL. See STATE.md for details."
  fi
}

FAIL_STREAK=0
LAST_MILESTONE=""

for ((i=1; i<=MAX_BEATS; i++)); do
  CUR_M=$(grep "^CURRENT_MILESTONE:" STATE.md | awk '{print $2}' || echo "M1")
  DONE_M=$(grep "^COMPLETED_MILESTONES:" STATE.md || echo "COMPLETED_MILESTONES: []")
  echo ""
  echo "============================================================"
  echo "  Beat $i / $MAX_BEATS | Milestone: $CUR_M | Model: $ACTIVE_MODEL | $(date '+%H:%M:%S')"
  echo "  $DONE_M"
  echo "============================================================"
  rm -f .loop-commit-msg
  LOG_FILE="$LOG_DIR/beat_$(printf '%02d' "$i").log"

  if ! run_beat "$ACTIVE_MODEL" "$LOG_FILE" || is_quota_or_limit_error "$LOG_FILE"; then
    if [ "$ACTIVE_MODEL" = "$PRIMARY_MODEL" ]; then
      echo ">>> Primary model ($PRIMARY_MODEL) hit limit or failed. Switching to $FALLBACK_MODEL..."
      ACTIVE_MODEL="$FALLBACK_MODEL"
      LOG_FILE="$LOG_DIR/beat_$(printf '%02d' "$i")_fallback.log"
      run_beat "$ACTIVE_MODEL" "$LOG_FILE" || true
    fi
  fi

  CUR_MILESTONE=$(grep "^CURRENT_MILESTONE:" STATE.md | awk '{print $2}' || echo "UNKNOWN")

  if grep -q "^STATUS: COMPLETE" STATE.md; then
    echo "Agent signaled COMPLETE. Running host-side final verification..."
    if ./scripts/verify.sh --final; then
      commit_beat "chore(release): complete M1-M4 remote-media-bridge"
      echo "SUCCESS: remote-media-bridge built and verified in $i beats!"
      exit 0
    else
      echo "Final verification FAILED. Reverting STATUS to IN_PROGRESS."
      sed -i.bak 's/^STATUS: COMPLETE/STATUS: IN_PROGRESS/' STATE.md && rm -f STATE.md.bak
    fi
  fi

  if ./scripts/verify.sh >/dev/null 2>&1; then
    FAIL_STREAK=0
    commit_beat "feat($CUR_MILESTONE): verified checkpoint via $ACTIVE_MODEL"
  else
    if [ "$CUR_MILESTONE" = "$LAST_MILESTONE" ]; then
      FAIL_STREAK=$((FAIL_STREAK + 1))
    else
      FAIL_STREAK=1
    fi
    LAST_MILESTONE="$CUR_MILESTONE"
    if [ "$FAIL_STREAK" -ge 3 ]; then
      {
        echo "# HELP_REQUEST — Stuck on $CUR_MILESTONE (Beat $i)"
        echo "Active model: $ACTIVE_MODEL"
        echo -e "\n## STATE.md\n"; cat STATE.md
        echo -e "\n## Last verify.sh Output\n"; ./scripts/verify.sh 2>&1 || true
        echo -e "\n## Git Diff Stat\n"; git diff --stat
      } > HELP_REQUEST.md
      notify-send "OpenCode Loop Paused" "Stuck 3 beats on $CUR_MILESTONE. Check HELP_REQUEST.md." 2>/dev/null || true
      echo "PAUSED: Stuck 3 beats on $CUR_MILESTONE. Inspect HELP_REQUEST.md."
      exit 2
    fi
  fi
done

echo "Reached MAX_BEATS ($MAX_BEATS) without passing final verification."
exit 1
