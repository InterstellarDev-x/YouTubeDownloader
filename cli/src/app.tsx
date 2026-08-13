import type { SelectOption } from "@opentui/core"
import { For, Show, createMemo, createSignal, onMount } from "solid-js"
import { useKeyboard, useRenderer } from "@opentui/solid"
import { downloadableFormats, formatDuration, formatLabel } from "./format"
import type { MediaFormat, MediaInfo, ProgressUpdate } from "./types"
import { checkYtDlp, downloadMedia, inspectMedia } from "./yt-dlp"

type Screen = "starting" | "url" | "checking" | "formats" | "downloading" | "done" | "error"

interface AppProps {
  outputDirectory: string
  binary?: string
}

const colors = {
  cyan: "#5eead4",
  blue: "#60a5fa",
  muted: "#94a3b8",
  panel: "#111827",
  red: "#fb7185",
  green: "#4ade80",
  yellow: "#facc15",
}

export function App(props: AppProps) {
  const renderer = useRenderer()
  const [screen, setScreen] = createSignal<Screen>("starting")
  const [version, setVersion] = createSignal("")
  const [url, setUrl] = createSignal("")
  const [info, setInfo] = createSignal<MediaInfo>()
  const [error, setError] = createSignal("")
  const [progress, setProgress] = createSignal<ProgressUpdate>({})
  const [filepath, setFilepath] = createSignal("")

  const options = createMemo<SelectOption[]>(() => downloadableFormats(info()?.formats || []).map((format) => ({
    name: formatLabel(format),
    description: `${format.protocol || "unknown protocol"} · ${format.acodec === "none" ? "audio merged automatically" : "audio included"}`,
    value: format,
  })))

  onMount(async () => {
    try {
      setVersion(await checkYtDlp(props.binary))
      setScreen("url")
    } catch (cause) {
      fail(cause)
    }
  })

  useKeyboard((key) => {
    if (key.ctrl && key.name === "c") renderer.destroy()
    if (key.name !== "escape") return
    if (screen() === "formats" || screen() === "done" || screen() === "error") {
      setInfo(undefined)
      setError("")
      setScreen("url")
    } else if (screen() !== "checking" && screen() !== "downloading") {
      renderer.destroy()
    }
  })

  async function inspect(value: string) {
    const cleanUrl = value.trim()
    if (!cleanUrl) return
    setUrl(cleanUrl)
    setScreen("checking")
    setError("")
    try {
      const result = await inspectMedia(cleanUrl, props.binary)
      setInfo(result)
      if (downloadableFormats(result.formats || []).length === 0) throw new Error("No downloadable video formats were returned.")
      setScreen("formats")
    } catch (cause) {
      fail(cause)
    }
  }

  async function download(option: SelectOption | null) {
    const format = option?.value as MediaFormat | undefined
    if (!format || screen() !== "formats") return
    setScreen("downloading")
    setProgress({ percent: "0%", speed: "starting", eta: "--" })
    try {
      const result = await downloadMedia(url(), format.format_id, props.outputDirectory, setProgress, props.binary)
      setFilepath(result.filepath || props.outputDirectory)
      setScreen("done")
    } catch (cause) {
      fail(cause)
    }
  }

  function fail(cause: unknown) {
    setError(cause instanceof Error ? cause.message : String(cause))
    setScreen("error")
  }

  return (
    <box flexDirection="column" width="100%" height="100%" backgroundColor="#090d16" padding={1} gap={1}>
      <box flexDirection="row" justifyContent="space-between">
        <text fg={colors.cyan}><strong>YT-DLP TESTER</strong> <span style={{ fg: colors.muted }}>local terminal edition</span></text>
        <text fg={colors.muted}>{version() ? `yt-dlp ${version()}` : "checking yt-dlp…"}</text>
      </box>

      <Show when={screen() === "starting"}>
        <Panel title="Starting"><text fg={colors.muted}>Checking the local yt-dlp installation…</text></Panel>
      </Show>

      <Show when={screen() === "url"}>
        <Panel title="Inspect media">
          <text fg="#e2e8f0">Paste a URL supported by yt-dlp, then press Enter.</text>
          <input
            focused
            width="100%"
            placeholder="https://www.youtube.com/watch?v=…"
            value={url()}
            onInput={setUrl}
            onSubmit={inspect as any}
            backgroundColor="#172033"
            focusedBackgroundColor="#1e293b"
            textColor="#f8fafc"
            cursorColor={colors.cyan}
          />
          <text fg={colors.muted}>Downloads: {props.outputDirectory}</text>
        </Panel>
      </Show>

      <Show when={screen() === "checking"}>
        <Panel title="Inspecting"><text fg={colors.yellow}>Reading metadata and available formats…</text></Panel>
      </Show>

      <Show when={screen() === "formats" && info()}>
        <Panel title={info()!.title} grow={1}>
          <text fg={colors.muted}>{info()!.uploader || info()!.extractor || "unknown source"} · {formatDuration(info()!.duration)} · {options().length} video formats</text>
          <text fg="#e2e8f0">Choose a format. Enter downloads it and merges the best available audio.</text>
          <select
            focused
            flexGrow={1}
            options={options()}
            onSelect={(_, option) => void download(option)}
            backgroundColor={colors.panel}
            focusedBackgroundColor={colors.panel}
            textColor="#cbd5e1"
            selectedBackgroundColor="#164e63"
            selectedTextColor="#ecfeff"
            descriptionColor="#64748b"
            selectedDescriptionColor="#a5f3fc"
            showScrollIndicator
            wrapSelection
          />
        </Panel>
      </Show>

      <Show when={screen() === "downloading"}>
        <Panel title="Downloading">
          <text fg={colors.green}><strong>{progress().percent || "0%"}</strong></text>
          <text fg="#e2e8f0">Speed: {progress().speed || "—"} · ETA: {progress().eta || "—"}</text>
          <text fg={colors.muted}>Downloading locally and merging with ffmpeg…</text>
        </Panel>
      </Show>

      <Show when={screen() === "done"}>
        <Panel title="Complete" borderColor={colors.green}>
          <text fg={colors.green}><strong>Download finished.</strong></text>
          <text fg="#e2e8f0">{filepath()}</text>
          <text fg={colors.muted}>Press Esc to inspect another URL.</text>
        </Panel>
      </Show>

      <Show when={screen() === "error"}>
        <Panel title="Something went wrong" borderColor={colors.red}>
          <text fg={colors.red}>{error()}</text>
          <text fg={colors.muted}>Press Esc to try another URL.</text>
        </Panel>
      </Show>

      <box flexDirection="row" justifyContent="space-between">
        <text fg={colors.muted}>↑↓ navigate · Enter select · Esc back</text>
        <text fg={colors.muted}>Ctrl+C quit</text>
      </box>
    </box>
  )
}

function Panel(props: {
  title: string
  borderColor?: string
  grow?: number
  children: unknown
}) {
  return (
    <box
      title={props.title}
      border
      borderStyle="rounded"
      borderColor={props.borderColor || colors.blue}
      backgroundColor={colors.panel}
      flexDirection="column"
      padding={1}
      gap={1}
      flexGrow={props.grow || 0}
    >
      {props.children as never}
    </box>
  )
}
