#!/usr/bin/env bash
# Releases the session-state mod into its marketplace.
#
#   bash scripts/release.sh [--trial] [marketplace checkout]
#
# Copies the release tagged session-state--v<version> through the allow-list
# below into <checkout>/plugins/session-state/, replacing that folder whole,
# validates the marketplace, and commits there. It never pushes: pushing the
# marketplace publishes the release.
#
# --trial copies the working tree instead, uncommitted files included, checks
# neither the tag nor the checkout's branch, and commits nothing. It is how a
# release is checked in the app before anything is committed.
#
# The checkout defaults to claude-code-plugins beside this repository.
# Runs in Git Bash on Windows, and in any bash with git, tar and claude.

set -euo pipefail

name=session-state
repo_slug=xpinjection/cc-session-state-mod

# The allow-list. A file added to the repository later never ships unless it
# is named here. Under the folders, tests and test fixtures stay behind.
files=(
  .claude-plugin/plugin.json
  .claude-plugin/icon.png
  hooks/hooks.json
  types/index.d.ts
  LICENSE
  NOTICE
  README.md
)
folders=(src docs/images)
is_shipped() { grep -v -E '\.test\.tsx?$' | grep -v -x -F 'src/testkit.ts' || true; }

die() { printf 'release: %s\n' "$*" >&2; exit 1; }
usage() { sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//'; }
# The first "version" of a plugin.json read from stdin.
version_of() {
  local v
  v=$(sed -n 's/^[[:space:]]*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p')
  printf '%s' "${v%%$'\n'*}"
}
# Whether the newline-separated list $1 holds the line $2.
holds() { [[ $'\n'$1$'\n' == *$'\n'"$2"$'\n'* ]]; }

trial=
market=
for arg in "$@"; do
  case $arg in
    --trial) trial=1 ;;
    -h | --help) usage; exit 0 ;;
    -*) die "unknown option $arg" ;;
    *)
      [ -z "$market" ] || die "give one marketplace checkout at most"
      market=$arg
      ;;
  esac
done

repo=$(cd "$(dirname "$0")/.." && pwd)
market=${market:-$repo/../claude-code-plugins}
[ -d "$market" ] || die "no marketplace checkout at $market"
market=$(cd "$market" && pwd)
git -C "$market" rev-parse --is-inside-work-tree > /dev/null 2>&1 \
  || die "$market is not a git checkout"
[ -f "$market/.claude-plugin/marketplace.json" ] \
  || die "$market holds no .claude-plugin/marketplace.json"
command -v claude > /dev/null || die "no claude CLI on the PATH, which validates the copy"
dest=$market/plugins/$name

# 1. The version, and its tag here.
version=$(version_of < "$repo/.claude-plugin/plugin.json")
[ -n "$version" ] || die "no version in .claude-plugin/plugin.json"
tag=$name--v$version
if [ -z "$trial" ]; then
  git -C "$repo" rev-parse -q --verify "refs/tags/$tag" > /dev/null \
    || die "no tag $tag here: commit, then run claude plugin tag --push"
  tagged=$(git -C "$repo" show "$tag:.claude-plugin/plugin.json" | version_of)
  [ "$tagged" = "$version" ] || die "$tag holds version ${tagged:-none}, not $version"
  commit=$(git -C "$repo" rev-parse "$tag^{commit}")
  # The marketplace commit names the tag and its commit: both must be public.
  git -C "$repo" ls-remote --exit-code --tags origin "refs/tags/$tag" > /dev/null \
    || die "the tag $tag is not on origin: run git push origin $tag"
  git -C "$repo" fetch -q origin main || die "cannot fetch origin main here"
  git -C "$repo" merge-base --is-ancestor "$commit" origin/main \
    || die "$tag's commit $commit is not on origin/main: push main first"
fi

# 2. The checkout: on main, clean, and level with origin/main.
if [ -z "$trial" ]; then
  branch=$(git -C "$market" symbolic-ref -q --short HEAD || true)
  [ "$branch" = main ] || die "the checkout is on ${branch:-a detached HEAD}, not main"
  [ -z "$(git -C "$market" status --porcelain)" ] \
    || die "the checkout has uncommitted changes: commit them, or throw a trial copy away"
  git -C "$market" fetch -q origin main || die "cannot fetch origin main in the checkout"
  [ "$(git -C "$market" rev-parse HEAD)" = "$(git -C "$market" rev-parse origin/main)" ] \
    || die "the checkout's main is not level with origin/main: pull, or push what it holds"
fi

# 3. A release only moves the version up: installs already made under the
#    released version update only to a higher one, so an equal or lower one
#    would give new installs other files than those installs.
released=$(git -C "$market" show "HEAD:plugins/$name/.claude-plugin/plugin.json" 2> /dev/null \
  | version_of || true)
if [ -n "$released" ]; then
  highest=$(printf '%s\n%s\n' "$released" "$version" | sort -V | tail -n 1)
  { [ "$version" != "$released" ] && [ "$highest" = "$version" ]; } \
    || die "the marketplace holds $name $released: release a version higher than that, not $version"
fi

# 4. The copy, from the tag (or the working tree), through the allow-list.
if [ -n "$trial" ]; then
  from="the working tree"
  list=$(git -C "$repo" -c core.quotePath=false ls-files --cached --others --exclude-standard \
    -- "${files[@]}" "${folders[@]}" | is_shipped)
else
  from=$tag
  list=$(git -C "$repo" -c core.quotePath=false ls-tree -r --name-only "$tag" \
    -- "${files[@]}" "${folders[@]}" | is_shipped)
fi
paths=()
while IFS= read -r f; do
  # A trial skips a tracked file deleted from the working tree.
  if [ -n "$f" ] && { [ -z "$trial" ] || [ -f "$repo/$f" ]; }; then paths+=("$f"); fi
done <<< "$list"
list=$(printf '%s\n' "${paths[@]}")
for f in "${files[@]}"; do
  holds "$list" "$f" || die "$f is missing from $from"
done
for d in "${folders[@]}"; do
  [[ $'\n'$list == *$'\n'"$d"/* ]] || die "$d/ is empty in $from"
done

# How to throw an uncommitted copy away: restore what the checkout's last
# commit holds of the folder, if anything, then remove the rest.
if git -C "$market" cat-file -e "HEAD:plugins/$name" 2> /dev/null; then
  discard="git restore plugins/ && git clean -fd plugins/"
else
  discard="git clean -fd plugins/"
fi

rm -rf "$dest"
mkdir -p "$dest"
if [ -n "$trial" ]; then
  printf '%s\n' "${paths[@]}" | tar -C "$repo" -cf - -T - | tar -C "$dest" -xf -
else
  git -C "$repo" archive --format=tar "$tag" -- "${paths[@]}" | tar -C "$dest" -xf -
fi
count=$(find "$dest" -type f | wc -l | tr -d ' ')
discard_note="To throw the copy away, run in $market: $discard"

# 5. Validation of the marketplace with the copy in it.
if ! claude plugin validate "$market"; then
  die "the marketplace does not validate, so nothing is committed. $discard_note"
fi
if ! claude plugin validate "$dest"; then
  die "the copied plugin does not validate, so nothing is committed. $discard_note"
fi

echo
if [ -n "$trial" ]; then
  echo "Trial: copied $name $version, $count files from $from, into $dest."
  echo "Nothing is committed."
  echo "$discard_note"
  exit 0
fi

# 6. The commit, which names the tag and its commit. No push.
git -C "$market" add -A -- "plugins/$name"
git -C "$market" commit -q -F - << EOF
$name $version

Copied from $repo_slug at the tag $tag, commit $commit.
EOF

echo "Committed $name $version in $market, $count files from $tag ($commit)."
echo "Nothing is pushed. Pushing publishes the release to everyone who adds the marketplace:"
echo "  git -C \"$market\" push origin main"
