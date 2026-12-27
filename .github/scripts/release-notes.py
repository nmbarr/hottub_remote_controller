#!/usr/bin/env python3
"""Print release notes listing only the changes that touched one directory.

Usage: release-notes.py PREVIOUS_TAG TAG PATH

Firmware and hardware share this repo but are released separately. GitHub's
generated notes list every pull request since the previous tag, so a firmware
release would list board changes and the other way round.
"""
import os
import re
import subprocess
import sys


def git(*args):
    return subprocess.run(
        ["git", *args], check=True, capture_output=True, text=True
    ).stdout


def describe(commit):
    """One line for a commit on main: a merged pull request or a direct push."""
    subject, _, body = git("log", "-1", "--format=%s%n%b", commit).partition("\n")
    merge = re.match(r"Merge pull request #(\d+) ", subject)
    if merge:
        # GitHub puts the pull request's title in the merge commit's body.
        title = body.strip().partition("\n")[0]
        return f"{title or subject} (#{merge[1]})"
    if re.search(r"\(#\d+\)$", subject):  # squash merge
        return subject
    return f"{subject} ({commit[:7]})"


def main():
    previous, tag, path = sys.argv[1:]
    # First parents only: each entry is something that landed on main.
    commits = git("rev-list", "--first-parent", f"{previous}..{tag}").split()
    print("## What's Changed")
    listed = False
    for commit in reversed(commits):
        if git("diff", "--name-only", f"{commit}^1", commit, "--", path).strip():
            print(f"* {describe(commit)}")
            listed = True
    if not listed:
        print(f"No changes in `{path}` since {previous}.")
    repo = os.environ.get("GITHUB_REPOSITORY")
    if repo:
        print(f"\nEverything since {previous}, including other parts of the repo: "
              f"https://github.com/{repo}/compare/{previous}...{tag}")


if __name__ == "__main__":
    main()
