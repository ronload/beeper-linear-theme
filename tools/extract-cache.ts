// Extract files from Linear desktop's Chromium cache by URL.
//
// Linear's desktop app loads its UI from static.linear.app, so the JS and CSS
// bundles live in the app's HTTP cache. Bodies are stored brotli or zstd
// compressed even when the cached headers say "identity", so each body is
// decompressed when possible.
//
// Usage:
//   node extract-cache.ts <outDir> <urlRegex> [cacheDir]
//
// Example:
//   node extract-cache.ts /tmp/linear-bundles 'startup-entry\.[^/]*\.js$'

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";

const DEFAULT_CACHE = path.join(os.homedir(), "Library/Application Support/Linear/Cache/Cache_Data");
const HEADER_SIZE = 24;
const EOF_MAGIC = Buffer.alloc(8);
EOF_MAGIC.writeBigUInt64LE(0xf4fa6f45970d41d8n);
const ZSTD_MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]);

interface Entry {
  url: string;
  body: Buffer;
}

// Read the URL and body of a Chromium simple-cache entry file.
function parse(data: Buffer): Entry | null {
  if (data.length < HEADER_SIZE) return null;
  const keyLen = data.readUInt32LE(12);
  const key = data.subarray(HEADER_SIZE, HEADER_SIZE + keyLen).toString("utf8");
  const bodyStart = HEADER_SIZE + keyLen;
  const eof = data.indexOf(EOF_MAGIC, bodyStart);
  if (eof < 0) return null;
  return { url: key.split(" ").at(-1) ?? "", body: data.subarray(bodyStart, eof) };
}

function decode(body: Buffer): Buffer {
  try {
    const out = body.subarray(0, 4).equals(ZSTD_MAGIC) ? zlib.zstdDecompressSync(body) : zlib.brotliDecompressSync(body);
    if (out.length) return out;
  } catch {
    // Not compressed, or not in a format we know: keep the body as is.
  }
  return body;
}

function main(): void {
  const [outDir, pattern, cacheDir = DEFAULT_CACHE] = process.argv.slice(2);
  if (!outDir || !pattern) {
    console.error("usage: node extract-cache.ts <outDir> <urlRegex> [cacheDir]");
    process.exit(1);
  }
  const urlRegex = new RegExp(pattern);
  fs.mkdirSync(outDir, { recursive: true });
  const seen = new Set<string>();
  for (const name of fs.readdirSync(cacheDir)) {
    if (!name.endsWith("_0")) continue;
    const entryPath = path.join(cacheDir, name);
    let entry: Entry | null;
    try {
      entry = parse(fs.readFileSync(entryPath));
    } catch {
      continue;
    }
    if (!entry) continue;
    const clean = entry.url.split("?")[0];
    if (!urlRegex.test(clean) || seen.has(clean)) continue;
    seen.add(clean);
    const fileName = (clean.split("/").at(-1) ?? "").replace(/[^A-Za-z0-9._-]/g, "_");
    const out = path.join(outDir, fileName);
    fs.writeFileSync(out, decode(entry.body));
    // Keep the cache entry's time so `ls -t` orders files by when Linear
    // fetched them, which tells the newest bundle apart.
    const st = fs.statSync(entryPath);
    fs.utimesSync(out, st.atime, st.mtime);
    console.log(fileName);
  }
  console.error(`extracted ${seen.size} files to ${outDir}`);
}

main();
