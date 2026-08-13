import type { MediaFormat } from "./types"

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes < 1) return "size unknown"
  const units = ["B", "KiB", "MiB", "GiB"]
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${value.toFixed(value >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`
}

export function formatDuration(seconds?: number): string {
  if (!seconds || seconds < 0) return "unknown duration"
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = Math.floor(seconds % 60)
  return hours > 0
    ? `${hours}:${minutes.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`
    : `${minutes}:${secs.toString().padStart(2, "0")}`
}

export function formatLabel(format: MediaFormat): string {
  const resolution = format.resolution || format.format_note || (format.height ? `${format.height}p` : "audio")
  const fps = format.fps ? ` ${format.fps}fps` : ""
  const codecs = [format.vcodec !== "none" ? format.vcodec : undefined, format.acodec !== "none" ? format.acodec : undefined]
    .filter(Boolean)
    .join(" + ")
  return `${format.format_id.padEnd(7)} ${resolution}${fps} · ${format.ext || "?"} · ${formatBytes(format.filesize || format.filesize_approx)}${codecs ? ` · ${codecs}` : ""}`
}

export function downloadableFormats(formats: MediaFormat[]): MediaFormat[] {
  return formats
    .filter((format) => format.format_id && format.vcodec !== "none")
    .sort((a, b) => (b.height || 0) - (a.height || 0) || (b.fps || 0) - (a.fps || 0))
}
