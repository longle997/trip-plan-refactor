#!/usr/bin/env python3
"""Build a bounded, deterministic context packet from explicitly selected files."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys

SENSITIVE_PARTS = {
    ".env", ".aws", ".ssh", ".gnupg", "secrets", "secret", "credentials",
    "credential", "private", "certs",
}
SENSITIVE_SUFFIXES = {".pem", ".key", ".p12", ".pfx", ".keystore"}


def is_sensitive(path):
    parts = {part.lower() for part in path.parts}
    return (bool(parts & SENSITIVE_PARTS) or any(part.startswith(".env.") for part in parts)
            or path.suffix.lower() in SENSITIVE_SUFFIXES)


def git_info(root, paths):
    try:
        revision = subprocess.run(
            ["git", "-C", str(root), "rev-parse", "HEAD"],
            capture_output=True, text=True, check=True, timeout=5,
        ).stdout.strip()
        status = subprocess.run(
            ["git", "-C", str(root), "status", "--short", "--", *paths],
            capture_output=True, text=True, check=True, timeout=5,
        ).stdout.strip().splitlines()
        return {"revision": revision, "selected_paths_dirty": bool(status),
                "selected_paths_status": status}
    except (OSError, subprocess.SubprocessError):
        return {"revision": None, "selected_paths_dirty": None,
                "selected_paths_status": None}


def collect_context(root, paths, max_bytes=24000):
    root = Path(root).resolve()
    if max_bytes < 1:
        raise ValueError("max_bytes must be positive")
    if not paths:
        raise ValueError("at least one explicit --path is required")

    files = []
    skipped = []
    remaining = max_bytes
    for raw_path in paths:
        relative = Path(raw_path)
        if relative.is_absolute() or ".." in relative.parts:
            raise ValueError(f"path must stay inside the selected root: {raw_path}")
        candidate = root / relative
        if candidate.is_symlink():
            skipped.append({"path": relative.as_posix(), "reason": "symlink"})
            continue
        resolved = candidate.resolve()
        if root not in resolved.parents and resolved != root:
            raise ValueError(f"path escapes selected root: {raw_path}")
        if is_sensitive(relative):
            skipped.append({"path": relative.as_posix(), "reason": "sensitive_path"})
            continue
        if not candidate.is_file():
            skipped.append({"path": relative.as_posix(), "reason": "missing_or_not_file"})
            continue

        data = candidate.read_bytes()
        digest = hashlib.sha256(data).hexdigest()
        if b"\x00" in data:
            skipped.append({"path": relative.as_posix(), "reason": "binary"})
            continue
        try:
            decoded = data.decode("utf-8")
        except UnicodeDecodeError:
            skipped.append({"path": relative.as_posix(), "reason": "not_utf8"})
            continue

        included = data[:remaining]
        content = included.decode("utf-8", errors="ignore")
        truncated = len(included) < len(data)
        files.append({
            "path": relative.as_posix(),
            "sha256": digest,
            "bytes": len(data),
            "included_bytes": len(content.encode("utf-8")),
            "line_count": decoded.count("\n") + (1 if decoded else 0),
            "truncated": truncated,
            "content": content,
        })
        remaining -= len(content.encode("utf-8"))
        if remaining <= 0:
            break

    included_paths = [item["path"] for item in files]
    return {
        "schema_version": 1,
        "root_name": root.name,
        "source": git_info(root, included_paths),
        "max_content_bytes": max_bytes,
        "included_content_bytes": max_bytes - remaining,
        "files": files,
        "skipped": skipped,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path.cwd())
    parser.add_argument("--path", action="append", required=True,
                        help="explicit repository-relative file path; repeat as needed")
    parser.add_argument("--max-bytes", type=int, default=24000,
                        help="total UTF-8 file content budget (default: 24000)")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        packet = collect_context(args.root, args.path, args.max_bytes)
        output = args.output.expanduser().resolve()
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(json.dumps(packet, indent=2, ensure_ascii=False) + "\n",
                          encoding="utf-8")
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    print(f"Wrote {output} ({packet['included_content_bytes']} content bytes, "
          f"{len(packet['files'])} files)")


if __name__ == "__main__":
    main()
