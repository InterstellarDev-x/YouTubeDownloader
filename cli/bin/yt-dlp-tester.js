#!/usr/bin/env node

import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const entry = fileURLToPath(new URL("../dist/index.js", import.meta.url))
const result = spawnSync("bun", [entry, ...process.argv.slice(2)], { stdio: "inherit" })

if (result.error?.code === "ENOENT") {
  console.error("yt-dlp-tester requires Bun. Install it from https://bun.sh and try again.")
  process.exit(1)
}

if (result.error) {
  console.error(`Unable to start yt-dlp-tester: ${result.error.message}`)
  process.exit(1)
}

process.exit(result.status ?? 1)
