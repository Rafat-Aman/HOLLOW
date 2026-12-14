#!/usr/bin/env bash
# Carry on an unfinished task brief unattended once usage limits reset.
#
# Usage: scripts/continue_after_limits.sh <claude-reset HH:MM> <codex-reset HH:MM> <brief> <plan-row>
#   e.g. scripts/continue_after_limits.sh 14:15 16:00 docs/tasks/R4-chapter2.md R4
#
# At the Claude reset time: if the brief's row in docs/PLAN.md is not marked Done and nobody has
# touched src/ or docs/ for 20 minutes (so an interactive session is not still working), run
# Claude Code headless to continue (it reviews, tests and commits per CLAUDE.md).
# At the Codex reset time: if it is still not done and idle, run Codex to implement what is left,
# then Claude again to review and commit.
# Stop it any time: touch .continue/stop   (or kill the PID in .continue/pid).
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
CLAUDE_AT="$1" CODEX_AT="$2" BRIEF="$3" ROW="$4"
STATE="$ROOT/.continue"
mkdir -p "$STATE"
echo $$ > "$STATE/pid"
log() { echo "[$(date '+%F %T')] $*"; }

done_yet() { grep -qE "^\| *$ROW *\|.*\*\*Done" docs/PLAN.md; }
stopped() { [[ -e "$STATE/stop" ]]; }
# Quiet for 20 minutes: no source, docs or test file changed.
idle() { [[ -z "$(find src docs tests -newermt '-20 minutes' -type f 2>/dev/null | head -1)" ]]; }
wait_until() {
  local target; target=$(date -d "$1" +%s)
  (( target < $(date +%s) - 3600 )) && target=$(date -d "tomorrow $1" +%s)
  while (( $(date +%s) < target )); do stopped && exit 0; sleep 60; done
}
wait_idle() {
  until idle; do stopped && exit 0; done_yet && return 1; log "work in progress, waiting"; sleep 300; done
}

PROMPT="You are continuing unattended work on this repo after a usage-limit reset. Follow CLAUDE.md
(Codex may still be at its limit: if the codex:codex-rescue agent fails, implement it yourself).
Task brief: $BRIEF. Read it first: its Progress list shows what is done. Check git status and git log
for partial work from the previous session, make it typecheck, then continue the unchecked items in
order, ticking them in the brief as you finish them. Verify with npx tsc --noEmit -p ., npx vitest run,
npm run build, and a headless playthrough with tools/test/drive.mjs against a Vite dev server you start
on 127.0.0.1:5173 (stop it when done). Commit and push working, reviewed steps with
scripts/commit_push.sh (no AI attribution). When everything in the brief is done, mark the $ROW row in
docs/PLAN.md as **Done <date>** and commit. Do not change git identity, do not touch other projects."

TOOLS=(Read Edit Write Glob Grep
  "Bash(npx tsc:*)" "Bash(npx vitest:*)" "Bash(npx vite:*)" "Bash(npm run:*)" "Bash(npm test:*)"
  "Bash(git status:*)" "Bash(git diff:*)" "Bash(git log:*)" "Bash(git show:*)"
  "Bash(scripts/commit_push.sh:*)" "Bash(node tools/test/*)" "Bash(adb:*)"
  "Bash(ls:*)" "Bash(cat:*)" "Bash(grep:*)" "Bash(sed -n:*)" "Bash(head:*)" "Bash(tail:*)"
  "Bash(pkill -f vite:*)" "Bash(sleep:*)" "Bash(montage:*)" "Bash(convert:*)" "Agent")

run_claude() {
  log "starting Claude Code"
  claude -p "$PROMPT" --permission-mode acceptEdits --allowedTools "${TOOLS[@]}" \
    >> "$STATE/claude-$(date +%H%M).log" 2>&1
  log "Claude Code exited ($?)"
}
run_codex() {
  log "starting Codex"
  codex exec -s workspace-write -C "$ROOT" "Implement the unchecked items of $BRIEF in this repo, following
docs/ENGINE.md and docs/LEVELS.md and the Chapter 1 code in src/chapters/ch1.ts. Tick items in the
brief's Progress list as you finish them. Keep npx tsc --noEmit -p . and npx vitest run passing.
Do not commit (a reviewer will)." >> "$STATE/codex-$(date +%H%M).log" 2>&1
  log "Codex exited ($?)"
}

log "waiting for Claude reset at $CLAUDE_AT (brief $BRIEF, plan row $ROW)"
wait_until "$CLAUDE_AT"
if ! done_yet && wait_idle; then run_claude; fi
done_yet && { log "done"; exit 0; }
log "waiting for Codex reset at $CODEX_AT"
wait_until "$CODEX_AT"
if ! done_yet && wait_idle; then run_codex; run_claude; fi
done_yet && log "done" || log "still not done; giving up (see logs in $STATE)"
