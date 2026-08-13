import { describe, expect, test } from "bun:test"
import { parseArgs } from "../src/args"

describe("CLI arguments", () => {
  test("supports output and yt-dlp overrides", () => {
    expect(parseArgs(["--output", "./downloads", "--yt-dlp", "/opt/bin/yt-dlp"])).toMatchObject({
      output: "./downloads",
      binary: "/opt/bin/yt-dlp",
    })
  })

  test("rejects unknown options", () => {
    expect(() => parseArgs(["--wat"])).toThrow("Unknown option")
  })
})
