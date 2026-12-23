#!/usr/bin/env python3
"""Check files intended for a public Git commit. No network or secret output."""
from pathlib import Path
import json
import re
import subprocess

ROOT = Path(__file__).resolve().parents[2]
PATTERNS = {
    "private key": rb"-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----",
    "AWS access ID": rb"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b",
    "GitHub token": rb"\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b",
    "AI provider token": rb"\bsk-(?:proj-|ant-api\d+-)?[A-Za-z0-9_-]{20,}\b",
    "Google API key": rb"AIza[0-9A-Za-z_-]{35}",
    "Slack token": rb"\bxox[baprs]-[A-Za-z0-9-]{12,}\b",
    "JWT": rb"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b",
    "internal workspace path": rb"/workspace/scratch/[a-f0-9]{8,}",
    "private IP": rb"(?<![\d.])(?:192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(?![\d.])",
}
BINARY = {".apk", ".aab", ".idsig", ".aar", ".jar", ".so", ".class", ".dex", ".tflite",
          ".traineddata", ".gguf", ".jks", ".keystore", ".p12", ".pfx", ".pem", ".key", ".db",
          ".sqlite", ".sqlite3", ".zip", ".tar", ".gz", ".pyc"}
PRIVATE_NAMES = {"journal.json", "local-chat.json", "local.properties", "credentials.json",
                 "keystore.properties", "signing.properties"}
PRIVATE_DIRS = {".local", "vendor", "out", "check", "backups", "backup", "diary", "exports", "photos", "secrets"}
ignored_walk = {".git", "__pycache__", ".pytest_cache", ".local", "check", "out"}
A = ROOT / "app/src/main/assets"


def candidates():
    # Use tracked AND unignored untracked files if a repo exists; check staged
    # blobs separately in Git, because a file might differ from its index copy.
    if (ROOT / ".git").exists():
        entries = subprocess.check_output(["git", "-C", str(ROOT), "ls-files", "--cached", "--others",
                                           "--exclude-standard", "-z"]).split(b"\0")
        return [ROOT / x.decode() for x in sorted(set(entries)) if x]
    return [p for p in ROOT.rglob("*") if p.is_file()
            and not ignored_walk.intersection(p.relative_to(ROOT).parts)]


def inspect(rel, data):
    problems = []
    p = Path(rel)
    if p.suffix.lower() in BINARY or p.name.lower() in PRIVATE_NAMES or PRIVATE_DIRS.intersection(p.parts):
        problems.append("local or private artifact")
    if p.name == ".env" or p.name.startswith(".env.") or re.fullmatch(r"FoodRings-.*\.json", p.name, re.I):
        problems.append("possible credentials or diary export")
    for name, regex in PATTERNS.items():
        if re.search(regex, data):
            problems.append(name)
    if rel == "app/src/main/assets/foods.js" and not re.search(rb", menus=\[\], featured=", data):
        problems.append("commercial menu snapshot")
    if rel == "app/src/main/assets/moremenus.js" and not re.search(rb"window\.MoreMenus\s*=\s*\[\]\s*;", data):
        problems.append("commercial menu snapshot")
    if rel == "tools/nutrition/menus.json" and json.loads(data) != []:
        problems.append("commercial menu snapshot")
    return problems


def main():
    errors = []
    files = candidates()
    for p in files:
        rel = p.relative_to(ROOT).as_posix()
        if p.is_symlink():
            errors.append((rel, "symlink"))
            continue
        if not p.is_file():
            # A staged deletion might be absent on disk.
            continue
        for name in inspect(rel, p.read_bytes()):
            errors.append((rel, name))
    # If tracked, verify the bytes which would be committed as well.
    if (ROOT / ".git").exists():
        staged = subprocess.check_output(["git", "-C", str(ROOT), "diff", "--cached", "--name-only",
                                          "--diff-filter=ACMR", "-z"]).split(b"\0")
        for name in staged:
            if not name:
                continue
            rel = name.decode()
            data = subprocess.check_output(["git", "-C", str(ROOT), "show", ":"+rel])
            for issue in inspect(rel, data):
                errors.append((rel, "staged: " + issue))
    for path, issue in errors:
        print("REVIEW", path, "—", issue)
    if errors:
        raise SystemExit("Publication check stopped; inspect the flagged files.")
    print(f"Publication check passed on {len(files)} candidate files. No matching secret or private-artifact patterns.")


if __name__ == "__main__":
    main()
