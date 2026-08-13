import { mkdir } from "node:fs/promises"
import { resolve } from "node:path"
import type { DownloadResult, MediaInfo, ProgressUpdate } from "./types"

export class YtDlpError extends Error {
  constructor(message: string, readonly output = "") {
    super(message)
    this.name = "YtDlpError"
  }
}

interface RunOptions {
  binary?: string
  onStdout?: (line: string) => void
}

async function run(args: string[], options: RunOptions = {}): Promise<string> {
  let process: ReturnType<typeof spawnYtDlp>
  try {
    process = spawnYtDlp(options.binary || processEnvBinary(), args)
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : String(cause)
    throw new YtDlpError("yt-dlp was not found. Install it and ensure it is available on PATH.", detail)
  }

  const stdoutLines: string[] = []
  const readStream = async (stream: ReadableStream<Uint8Array>, collect: boolean) => {
    const reader = stream.getReader()
    const decoder = new TextDecoder()
    let pending = ""
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      pending += decoder.decode(value, { stream: true })
      const lines = pending.split(/\r?\n/)
      pending = lines.pop() || ""
      for (const line of lines) {
        if (collect) stdoutLines.push(line)
        options.onStdout?.(line)
      }
    }
    pending += decoder.decode()
    if (pending) {
      if (collect) stdoutLines.push(pending)
      options.onStdout?.(pending)
    }
  }

  const stderrPromise = new Response(process.stderr).text()
  await Promise.all([readStream(process.stdout, true), process.exited])
  const stderr = await stderrPromise

  if (process.exitCode !== 0) {
    const detail = stderr.trim() || stdoutLines.join("\n").trim()
    if (process.exitCode === 127 || detail.includes("ENOENT")) {
      throw new YtDlpError("yt-dlp was not found. Install it and ensure it is available on PATH.", detail)
    }
    throw new YtDlpError(lastUsefulLine(detail) || `yt-dlp exited with code ${process.exitCode}`, detail)
  }

  return stdoutLines.join("\n")
}

function spawnYtDlp(binary: string, args: string[]) {
  return Bun.spawn([binary, ...args], {
    stdout: "pipe" as const,
    stderr: "pipe" as const,
  })
}

function processEnvBinary(): string {
  return process.env.YT_DLP_BINARY || "yt-dlp"
}

function lastUsefulLine(output: string): string {
  const lines = output.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  const error = [...lines].reverse().find((line) => line.startsWith("ERROR:"))
  return (error || lines.at(-1) || "").replace(/^ERROR:\s*/, "")
}

export async function checkYtDlp(binary?: string): Promise<string> {
  return (await run(["--version"], { binary })).trim()
}

export async function inspectMedia(url: string, binary?: string): Promise<MediaInfo> {
  const output = await run([
    "--dump-single-json",
    "--skip-download",
    "--no-playlist",
    "--no-warnings",
    url,
  ], { binary })
  try {
    return JSON.parse(output) as MediaInfo
  } catch {
    throw new YtDlpError("yt-dlp returned invalid metadata.", output)
  }
}

export async function downloadMedia(
  url: string,
  formatId: string,
  outputDirectory: string,
  onProgress?: (progress: ProgressUpdate) => void,
  binary?: string,
): Promise<DownloadResult> {
  const destination = resolve(outputDirectory)
  await mkdir(destination, { recursive: true })

  let filepath: string | undefined
  await run([
    "--no-playlist",
    "--newline",
    "--format",
    `${formatId}+bestaudio/best`,
    "--merge-output-format",
    "mp4",
    "--output",
    `${destination}/%(title)s [%(id)s].%(ext)s`,
    "--progress-template",
    "download:__YTDLP_PROGRESS__:%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s",
    "--print",
    "after_move:__YTDLP_FILE__:%(filepath)s",
    url,
  ], {
    binary,
    onStdout(line) {
      if (line.startsWith("__YTDLP_FILE__:")) filepath = line.slice("__YTDLP_FILE__:".length).trim()
      if (line.startsWith("__YTDLP_PROGRESS__:")) {
        const [percent, speed, eta] = line.slice("__YTDLP_PROGRESS__:".length).split("|")
        onProgress?.({ percent: percent?.trim(), speed: speed?.trim(), eta: eta?.trim() })
      }
    },
  })

  return { filepath }
}
