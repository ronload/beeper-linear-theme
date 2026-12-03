"""Extract files from Linear desktop's Chromium cache by URL.

Linear's desktop app loads its UI from static.linear.app, so the JS and CSS
bundles live in the app's HTTP cache. Bodies are stored brotli or zstd
compressed even when the cached headers say "identity", so each body is
decompressed when possible.

Usage:
    python3 -I extract_cache.py <out_dir> <url_regex> [cache_dir]

Example:
    python3 -I extract_cache.py /tmp/linear-js 'startup-entry\\.[^/]*\\.js$'
"""
import os
import re
import struct
import subprocess
import sys

DEFAULT_CACHE = os.path.expanduser("~/Library/Application Support/Linear/Cache/Cache_Data")
EOF_MAGIC = struct.pack("<Q", 0xF4FA6F45970D41D8)
HEADER_SIZE = 24


def parse(path):
    """Return (url, body) for a Chromium simple-cache entry file."""
    with open(path, "rb") as fh:
        data = fh.read()
    if len(data) < HEADER_SIZE:
        return None
    key_len = struct.unpack_from("<I", data, 12)[0]
    key = data[HEADER_SIZE:HEADER_SIZE + key_len].decode("utf-8", "replace")
    body_start = HEADER_SIZE + key_len
    eof = data.find(EOF_MAGIC, body_start)
    if eof < 0:
        return None
    return key.split(" ")[-1], data[body_start:eof]


def decode(body):
    for cmd in (["brotli", "-d", "-c"], ["zstd", "-d", "-c"]):
        try:
            out = subprocess.run(cmd, input=body, capture_output=True)
        except FileNotFoundError:
            continue
        if out.returncode == 0 and out.stdout:
            return out.stdout
    return body


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    out_dir, pattern = sys.argv[1], re.compile(sys.argv[2])
    cache_dir = sys.argv[3] if len(sys.argv) > 3 else DEFAULT_CACHE
    os.makedirs(out_dir, exist_ok=True)
    seen = set()
    for name in os.listdir(cache_dir):
        if not name.endswith("_0"):
            continue
        entry = os.path.join(cache_dir, name)
        try:
            parsed = parse(entry)
        except OSError:
            continue
        if not parsed:
            continue
        url, body = parsed
        clean = url.split("?")[0]
        if not pattern.search(clean) or clean in seen:
            continue
        seen.add(clean)
        fname = re.sub(r"[^A-Za-z0-9._-]", "_", clean.split("/")[-1])
        out = os.path.join(out_dir, fname)
        with open(out, "wb") as fh:
            fh.write(decode(body))
        # Keep the cache entry's time so `ls -t` orders files by when Linear
        # fetched them, which tells the newest bundle apart.
        st = os.stat(entry)
        os.utime(out, (st.st_atime, st.st_mtime))
        print(fname)
    print(f"extracted {len(seen)} files to {out_dir}", file=sys.stderr)


if __name__ == "__main__":
    main()
