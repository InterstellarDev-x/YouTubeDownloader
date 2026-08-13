#!/usr/bin/env bun

import { render } from "@opentui/solid"
import { HELP, parseArgs } from "./args"
import { App } from "./app"

let options
try {
  options = parseArgs(process.argv.slice(2))
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  console.error("Run yt-dlp-tester --help for usage.")
  process.exit(2)
}

if (options.help) {
  console.log(HELP)
  process.exit(0)
}

await render(() => <App outputDirectory={options.output} binary={options.binary} />, {
  targetFps: 30,
  exitOnCtrlC: false,
})
