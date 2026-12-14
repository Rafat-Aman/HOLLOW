#!/usr/bin/env bash
# Commit all changes and push to GitHub, authored solely by the repo owner.
# Usage: scripts/commit_push.sh "commit message"
set -euo pipefail

REPO_URL="https://github.com/Rafat-Aman/HOLLOW.git"
BRANCH="main"

cd "$(git rev-parse --show-toplevel)"

msg="${1:-}"
if [[ -z "$msg" ]]; then
  echo "Usage: $0 \"commit message\"" >&2
  exit 1
fi

# Identity comes from your git config; author and committer are both you.
NAME="$(git config user.name)"
EMAIL="$(git config user.email)"
export GIT_AUTHOR_NAME="$NAME" GIT_AUTHOR_EMAIL="$EMAIL"
export GIT_COMMITTER_NAME="$NAME" GIT_COMMITTER_EMAIL="$EMAIL"

# Remove any co-author / generated-by trailers so no other name appears.
clean_msg="$(printf '%s\n' "$msg" | grep -viE '^(co-authored-by:|.*generated with \[?claude)' || true)"

# Ensure remote is set.
if ! git remote get-url origin >/dev/null 2>&1; then
  git remote add origin "$REPO_URL"
fi

git add -A
if git diff --cached --quiet; then
  echo "Nothing to commit."
else
  git commit -q -m "$clean_msg"
  echo "Committed: $(git log -1 --format='%h %an <%ae> — %s')"
fi

git push -u origin "HEAD:$BRANCH"
