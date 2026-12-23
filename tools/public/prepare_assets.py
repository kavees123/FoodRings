#!/usr/bin/env python3
"""Prepare public build assets without committing binary files or private menus.

All imported/fetched runtime components are checked against the exact v1.8.2
asset digests. Archive member names are chosen by this script; no extractall.
A separately compiled optional Qwen JNI library is allowed for local builds.
"""
from __future__ import annotations
import argparse
import hashlib
import io
import json
from pathlib import Path
import re
import tarfile
import tempfile
import urllib.request
from urllib.parse import urlsplit
import zipfile

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = json.loads((Path(__file__).with_name("assets.json")).read_text())
MAX_DOWNLOAD = 100 * 1024 * 1024
OVERLAY = ROOT / ".local/menus"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def checked(data, record):
    if len(data) != record["bytes"] or digest(data) != record["sha256"]:
        raise ValueError("Unexpected bytes or SHA-256 for " + record["path"])
    return data


def bounded_read(stream, limit):
    data = stream.read(limit + 1)
    if len(data) > limit:
        raise ValueError("File exceeds the expected size")
    return data


def atomic_install(path, data):
    if path.is_symlink() or any(p.is_symlink() for p in path.parents if p.is_relative_to(ROOT)):
        raise ValueError("Refusing symlink destination: " + str(path))
    if path.exists() and path.read_bytes() == data:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        temp = Path(f.name)
        f.write(data)
    try:
        temp.replace(path)
    finally:
        temp.unlink(missing_ok=True)


def archive_member(z, record):
    name = record["path"]
    candidates = [i for i in z.infolist()
                  if i.filename in (name, "FoodRings/" + name)]
    if len(candidates) != 1 or candidates[0].file_size != record["bytes"]:
        raise ValueError("Missing or unexpected archive member: " + name)
    with z.open(candidates[0]) as f:
        return checked(bounded_read(f, record["bytes"]), record)


def install_original(path, menus):
    with zipfile.ZipFile(path) as z:
        jobs = [(ROOT / rec["path"], archive_member(z, rec))
                for rec in MANIFEST["runtime"]]
        if menus:
            jobs.extend((OVERLAY / Path(rec["path"]).name, archive_member(z, rec))
                        for rec in MANIFEST["private_menu_overlay"])
    for dest, data in jobs:
        atomic_install(dest, data)
    print("Restored verified local assets. No source files or signing credentials imported.")
    if menus:
        print("Private menu files are under .local/menus. Use FOODRINGS_LOCAL_MENUS=1 only in a private build.")


class HTTPSRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urlsplit(newurl)
        if target.scheme != "https" or target.username or target.password:
            raise ValueError("Refusing insecure redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def download(url, path):
    urlparts = urlsplit(url)
    if urlparts.scheme != "https" or urlparts.username or urlparts.password:
        raise ValueError("Expected a public HTTPS dependency URL")
    print("Downloading", path.name, "from", urlparts.hostname)
    op = urllib.request.build_opener(HTTPSRedirect())
    req = urllib.request.Request(url, headers={"User-Agent": "FoodRings-dependency-setup/1.8.2"})
    with op.open(req, timeout=90) as f:
        data = bounded_read(f, MAX_DOWNLOAD)
    atomic_install(path, data)


def read_size(path):
    with path.open("rb") as f:
        return bounded_read(f, MAX_DOWNLOAD)


def match_model(data, record):
    # Kaggle may provide the raw model or an archive. Do not extract paths.
    if len(data) == record["bytes"] and digest(data) == record["sha256"]:
        return data
    if zipfile.is_zipfile(io.BytesIO(data)):
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            for item in z.infolist():
                if item.file_size != record["bytes"]:
                    continue
                with z.open(item) as f:
                    match = bounded_read(f, record["bytes"])
                if digest(match) == record["sha256"]:
                    return match
    else:
        with tarfile.open(fileobj=io.BytesIO(data), mode="r:*") as z:
            for item in z:
                if not item.isfile() or item.size != record["bytes"]:
                    continue
                f = z.extractfile(item)
                if f is None:
                    continue
                with f:
                    match = bounded_read(f, record["bytes"])
                if digest(match) == record["sha256"]:
                    return match
    raise ValueError("The pinned Google AIY model was not found in this download.")


def install_public(directory, fetch):
    directory.mkdir(parents=True, exist_ok=True)
    sources = {}
    for key, src in MANIFEST["sources"].items():
        path = directory / src["name"]
        if not path.is_file():
            if not fetch:
                raise FileNotFoundError("Download " + src["url"] + " and save as " + str(path))
            download(src["url"], path)
        sources[key] = read_size(path)
    jobs = []
    for record in MANIFEST["runtime"]:
        if record["optional"]:
            continue
        data = sources[record["source"]]
        if "member" in record:
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                item = z.getinfo(record["member"])
                if item.file_size != record["bytes"]:
                    raise ValueError("Unexpected archive member size")
                with z.open(item) as f:
                    data = bounded_read(f, record["bytes"])
        elif record.get("model"):
            data = match_model(data, record)
        jobs.append((ROOT / record["path"], checked(data, record)))
    for dest, data in jobs:
        atomic_install(dest, data)
    print("Installed pinned runtime assets. Build Qwen separately if wanted.")


def verify(with_menus=False):
    for rec in MANIFEST["runtime"]:
        p = ROOT / rec["path"]
        if rec["optional"]:
            if not p.is_file():
                print("Optional Qwen JNI absent; see tools/qwen/README.md.")
            elif digest(p.read_bytes()) != rec["sha256"]:
                print("Optional Qwen JNI is a local build; original digest differs.")
            continue
        if not p.is_file():
            raise FileNotFoundError(rec["path"] + " missing; run tools/public/prepare_assets.py first")
        checked(p.read_bytes(), rec)
    # Prevent stray jars or shared objects from being silently packaged.
    allowed = {r["path"] for r in MANIFEST["runtime"]}
    for folder in (ROOT / "app/libs", ROOT / "app/src/main/jniLibs"):
        for p in folder.rglob("*"):
            if p.is_file() and p.relative_to(ROOT).as_posix() not in allowed:
                raise ValueError("Unexpected local binary: " + str(p.relative_to(ROOT)))
    if not with_menus:
        # The default build must not silently contain a copied menu snapshot.
        if not re.search(r", menus=\[\], featured=", (ROOT / "app/src/main/assets/foods.js").read_text()):
            raise ValueError("Public foods.js must have an empty restaurant snapshot.")
        if not re.search(r"window\.MoreMenus\s*=\s*\[\]\s*;", (ROOT / "app/src/main/assets/moremenus.js").read_text()):
            raise ValueError("Public moremenus.js must have an empty restaurant snapshot.")
    else:
        for rec in MANIFEST["private_menu_overlay"]:
            checked((OVERLAY / Path(rec["path"]).name).read_bytes(), rec)
    print("Verified required runtime assets.")


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument("--from-archive", type=Path, metavar="FOODRINGS_SOURCE_ZIP")
    mode.add_argument("--downloads", type=Path, metavar="FOLDER", help="use manually downloaded upstream archives")
    mode.add_argument("--fetch", action="store_true", help="download public pinned artifacts")
    mode.add_argument("--verify", action="store_true", help="check installed build assets")
    ap.add_argument("--private-menus", action="store_true", help="restore or verify original private menu overlay from the v1.8.2 archive")
    args = ap.parse_args()
    if args.private_menus and not (args.from_archive or args.verify):
        ap.error("--private-menus requires --from-archive or --verify")
    try:
        if args.from_archive:
            install_original(args.from_archive, args.private_menus)
            verify(args.private_menus)
        elif args.verify:
            verify(args.private_menus)
        else:
            install_public(args.downloads or ROOT / ".local/downloads", args.fetch)
            verify()
    except (OSError, ValueError, KeyError, zipfile.BadZipFile, tarfile.TarError) as e:
        ap.exit(1, "Asset setup stopped: " + str(e) + "\n")


if __name__ == "__main__":
    main()
