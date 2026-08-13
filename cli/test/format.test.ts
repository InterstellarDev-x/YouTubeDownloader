import { describe, expect, test } from "bun:test"
import { downloadableFormats, formatBytes, formatDuration, formatLabel } from "../src/format"

describe("format helpers", () => {
  test("formats durations and byte sizes", () => {
    expect(formatDuration(65)).toBe("1:05")
    expect(formatDuration(3661)).toBe("1:01:01")
    expect(formatBytes(1_048_576)).toBe("1.0 MiB")
  })

  test("keeps video formats and sorts highest resolution first", () => {
    const formats = downloadableFormats([
      { format_id: "audio", vcodec: "none", acodec: "opus" },
      { format_id: "360", height: 360, vcodec: "avc1", acodec: "mp4a" },
      { format_id: "1080", height: 1080, vcodec: "av01", acodec: "none" },
    ])
    expect(formats.map((format) => format.format_id)).toEqual(["1080", "360"])
    expect(formatLabel(formats[0])).toContain("1080p")
  })
})
