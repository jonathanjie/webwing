#!/bin/bash
# Publishes a clean copy of the committed tree to the public GitHub repository.
#
# The local repository keeps private material that must never be public. This script exports HEAD, removes
# those paths, refuses to continue if any confidential term from private/banned-words.json is still present,
# then commits the result in a separate public working copy with the owner's GitHub noreply address.
#
# Usage: scripts/publish-public.sh "commit message"
set -euo pipefail

REPO_ROOT="$(git rev-parse --show-toplevel)"
PUBLIC_REMOTE="https://github.com/jonathanjie/webwing.git"
PUBLIC_DIR="${PUBLIC_DIR:-$REPO_ROOT/../WebWing-public}"
AUTHOR_NAME="jonathanjie"
AUTHOR_EMAIL="625200+jonathanjie@users.noreply.github.com" # GitHub noreply address; keeps the work email private
MESSAGE="${1:?give a commit message}"

# Paths that stay local only.
PRIVATE_PATHS=(private sources tasks docs/whitepaper/REVIEW-LOG.md docs/whitepaper/REVIEW-RUBRIC.md)

cd "$REPO_ROOT"
if [[ -n "$(git status --porcelain -- . ':!.claude' ':!.openai')" ]]; then
  echo "Commit or stash local changes first: only committed work is published." >&2
  exit 1
fi

export_dir="$(mktemp -d)"
trap 'rm -rf "$export_dir"' EXIT
git archive HEAD | tar -x -C "$export_dir"
for path in "${PRIVATE_PATHS[@]}"; do rm -rf "${export_dir:?}/$path"; done

# Guard: no confidential term may leave the machine. Text files are checked; binary files (PDF, images) are
# skipped, so their Markdown sources must be clean.
node - "$export_dir" "$REPO_ROOT/private/banned-words.json" "$MESSAGE" <<'NODE'
const { readFileSync, readdirSync, statSync } = require("node:fs");
const { join } = require("node:path");
const [root, rulesFile, message] = process.argv.slice(2);
const rules = JSON.parse(readFileSync(rulesFile, "utf8")).banned.map(({ pattern, flags }) => new RegExp(pattern, flags));
// Known harmless hits, each tied to one file and one rule pattern. Keep this list short and specific.
const allowed = JSON.parse(readFileSync(rulesFile, "utf8")).allowed ?? [];
const isAllowed = (file, rule) => allowed.some((entry) => entry.file === file && entry.pattern === rule.source);
const hits = [];
for (const rule of rules) if (rule.test(message)) hits.push(`commit message: ${rule} matched`);
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) { walk(path); continue; }
    if (/\.(png|jpe?g|pdf|docx|xlsx|woff2?)$/i.test(name)) continue;
    const text = readFileSync(path, "utf8");
    const file = path.slice(root.length + 1);
    for (const rule of rules) {
      if (isAllowed(file, rule)) continue;
      const match = text.match(rule);
      if (match) hits.push(`${file}: ${rule} matched "${match[0]}"`);
    }
  }
};
walk(root);
if (hits.length) { console.error("Refusing to publish. Confidential terms found:\n" + hits.join("\n")); process.exit(1); }
console.log("Guard passed: no confidential terms in the export.");
NODE

if [[ ! -d "$PUBLIC_DIR/.git" ]]; then
  git clone "$PUBLIC_REMOTE" "$PUBLIC_DIR" 2>/dev/null || { mkdir -p "$PUBLIC_DIR"; git -C "$PUBLIC_DIR" init -b main; git -C "$PUBLIC_DIR" remote add origin "$PUBLIC_REMOTE"; }
fi

# Mirror the export into the public working copy (its .git and the forge-std submodule stay in place).
rsync -a --delete --exclude .git --exclude lib/forge-std "$export_dir"/ "$PUBLIC_DIR"/
cd "$PUBLIC_DIR"
if ! git ls-files --stage lib/forge-std | grep -q '^160000'; then
  git submodule add --force https://github.com/foundry-rs/forge-std lib/forge-std >/dev/null
  git -C lib/forge-std checkout -q v1.11.0
fi
git config http.postBuffer 524288000 # images and PDFs exceed the default HTTP buffer
git add -A
if git diff --cached --quiet; then echo "Nothing new to publish."; exit 0; fi
git -c user.name="$AUTHOR_NAME" -c user.email="$AUTHOR_EMAIL" commit -q -m "$MESSAGE"
git push -u origin main
echo "Published to $PUBLIC_REMOTE"
