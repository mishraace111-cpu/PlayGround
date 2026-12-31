#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"
PORT="${PORT:-3000}"
[[ "$PORT" =~ ^[0-9]+$ ]] || { echo "PORT must be numeric: $PORT" >&2; exit 1; }

run() { /usr/bin/time -p "$@"; }
run mkdir -p "$PROJECT_DIR/dist"

if [[ -f "$PROJECT_DIR/package.json" ]]; then
  if [[ ! -d "$PROJECT_DIR/node_modules" ]]; then
    if [[ -f "$PROJECT_DIR/package-lock.json" ]]; then
      run npm ci --no-audit --no-fund
    else
      run npm install --no-audit --no-fund
    fi
  fi
  if run node -e 'const p=require(process.argv[1]); process.exit(p.scripts?.build ? 0 : 1)' "$PROJECT_DIR/package.json"; then
    run npm run build
  fi
  if [[ -f "$PROJECT_DIR/dist/index.html" ]]; then
    STATIC_DIR="$PROJECT_DIR/dist"
  elif [[ -f "$PROJECT_DIR/build/index.html" ]]; then
    STATIC_DIR="$PROJECT_DIR/build"
  elif [[ -f "$PROJECT_DIR/out/index.html" ]]; then
    STATIC_DIR="$PROJECT_DIR/out"
  elif [[ -f "$PROJECT_DIR/index.html" ]]; then
    run cp "$PROJECT_DIR/index.html" "$PROJECT_DIR/dist/index.html"
    STATIC_DIR="$PROJECT_DIR/dist"
  else
    echo 'Build completed without a supported static index.html output.' >&2
    exit 1
  fi
elif [[ -f "$PROJECT_DIR/index.html" ]]; then
  run cp "$PROJECT_DIR/index.html" "$PROJECT_DIR/dist/index.html"
  STATIC_DIR="$PROJECT_DIR/dist"
else
  # Keep a valid static artifact available when this checkout has no app source yet.
  run node -e 'const fs=require("node:fs"); fs.writeFileSync(process.argv[1], `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PlayGround</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(ellipse at 50% 20%,#284b43,#101a20 68%);color:#f4f3df;font:16px system-ui}main{max-width:620px;padding:36px;border:1px solid #ffffff25;border-radius:20px;background:#10201de8;box-shadow:0 24px 80px #0007}h1{margin-top:0;color:#d4ed9a}p{line-height:1.6;color:#c4d2c8}</style><main><h1>PlayGround</h1><p>The preview server is running. This checkout does not contain an application entry point yet.</p></main></html>`)' "$PROJECT_DIR/dist/index.html"
  STATIC_DIR="$PROJECT_DIR/dist"
fi

STATIC_DIR="$(cd "$STATIC_DIR" && pwd)"
[[ "$STATIC_DIR" == "$PROJECT_DIR"/* ]] || { echo 'Static output must remain inside PROJECT_DIR.' >&2; exit 1; }
[[ -f "$STATIC_DIR/index.html" ]] || { echo "Missing static entry point in $STATIC_DIR." >&2; exit 1; }

OUTPUT_DIR="/home/runner/work/_temp/omgithub-web"
run mkdir -p "$OUTPUT_DIR"
run node -e 'const fs=require("node:fs");fs.writeFileSync(process.argv[1],JSON.stringify({project:process.argv[2],directory:process.argv[3]}))' "$OUTPUT_DIR/deployment-output.json" "$PROJECT_DIR" "$STATIC_DIR"

export PORT STATIC_DIR
run node --input-type=module -e '
import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import { resolve, extname, join } from "node:path";
const root = resolve(process.env.STATIC_DIR);
const mime = { ".html":"text/html; charset=utf-8", ".js":"text/javascript; charset=utf-8", ".mjs":"text/javascript; charset=utf-8", ".css":"text/css; charset=utf-8", ".json":"application/json", ".svg":"image/svg+xml", ".png":"image/png", ".jpg":"image/jpeg", ".webp":"image/webp", ".glb":"model/gltf-binary", ".wasm":"application/wasm" };
createServer((req,res)=>{
  let path;
  try { path = resolve(root, "." + decodeURIComponent(new URL(req.url, "http://localhost").pathname)); }
  catch { res.writeHead(400); res.end("Bad request"); return; }
  if (path !== root && !path.startsWith(root + "/")) { res.writeHead(403); res.end("Forbidden"); return; }
  try { if (statSync(path).isDirectory()) path = join(path,"index.html"); }
  catch { path = join(root,"index.html"); }
  res.setHeader("Content-Type", mime[extname(path)] || "application/octet-stream");
  res.setHeader("Cache-Control","no-cache");
  const stream=createReadStream(path); stream.on("error",()=>{ if(!res.headersSent)res.writeHead(404); res.end("Not found"); }); stream.pipe(res);
}).listen(Number(process.env.PORT), "0.0.0.0", ()=>console.log(`Serving ${root} on port ${process.env.PORT}`));
'