#!/usr/bin/env bun
// @bun

// src/index.tsx
import { createComponent as _$createComponent2 } from "@opentui/solid";
import { render } from "@opentui/solid";

// src/args.ts
function parseArgs(args) {
  const options = { output: process.cwd(), help: false };
  for (let index = 0;index < args.length; index++) {
    const arg = args[index];
    if (arg === "--help" || arg === "-h")
      options.help = true;
    else if (arg === "--output" || arg === "-o")
      options.output = requireValue(args, ++index, arg);
    else if (arg === "--yt-dlp")
      options.binary = requireValue(args, ++index, arg);
    else
      throw new Error(`Unknown option: ${arg}`);
  }
  return options;
}
function requireValue(args, index, option) {
  const value = args[index];
  if (!value)
    throw new Error(`${option} requires a value`);
  return value;
}
var HELP = `yt-dlp-tester [options]

Interactive terminal UI that runs yt-dlp locally.

Options:
  -o, --output <directory>  Download destination (default: current directory)
      --yt-dlp <path>       Custom yt-dlp executable
  -h, --help                Show this help
`;

// src/app.tsx
import { createComponent as _$createComponent } from "@opentui/solid";
import { effect as _$effect } from "@opentui/solid";
import { insert as _$insert } from "@opentui/solid";
import { memo as _$memo } from "@opentui/solid";
import { createTextNode as _$createTextNode } from "@opentui/solid";
import { insertNode as _$insertNode } from "@opentui/solid";
import { setProp as _$setProp } from "@opentui/solid";
import { createElement as _$createElement } from "@opentui/solid";
import { Show, createMemo, createSignal, onMount } from "solid-js";
import { useKeyboard, useRenderer } from "@opentui/solid";

// src/format.ts
function formatBytes(bytes) {
  if (!bytes || bytes < 1)
    return "size unknown";
  const units = ["B", "KiB", "MiB", "GiB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(value >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}
function formatDuration(seconds) {
  if (!seconds || seconds < 0)
    return "unknown duration";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  const secs = Math.floor(seconds % 60);
  return hours > 0 ? `${hours}:${minutes.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}` : `${minutes}:${secs.toString().padStart(2, "0")}`;
}
function formatLabel(format) {
  const resolution = format.resolution || format.format_note || (format.height ? `${format.height}p` : "audio");
  const fps = format.fps ? ` ${format.fps}fps` : "";
  const codecs = [format.vcodec !== "none" ? format.vcodec : undefined, format.acodec !== "none" ? format.acodec : undefined].filter(Boolean).join(" + ");
  return `${format.format_id.padEnd(7)} ${resolution}${fps} \xB7 ${format.ext || "?"} \xB7 ${formatBytes(format.filesize || format.filesize_approx)}${codecs ? ` \xB7 ${codecs}` : ""}`;
}
function downloadableFormats(formats) {
  return formats.filter((format) => format.format_id && format.vcodec !== "none").sort((a, b) => (b.height || 0) - (a.height || 0) || (b.fps || 0) - (a.fps || 0));
}

// src/yt-dlp.ts
import { mkdir } from "fs/promises";
import { resolve } from "path";

class YtDlpError extends Error {
  output;
  constructor(message, output = "") {
    super(message);
    this.output = output;
    this.name = "YtDlpError";
  }
}
async function run(args, options = {}) {
  let process2;
  try {
    process2 = spawnYtDlp(options.binary || processEnvBinary(), args);
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    throw new YtDlpError("yt-dlp was not found. Install it and ensure it is available on PATH.", detail);
  }
  const stdoutLines = [];
  const readStream = async (stream, collect) => {
    const reader = stream.getReader();
    const decoder = new TextDecoder;
    let pending = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done)
        break;
      pending += decoder.decode(value, { stream: true });
      const lines = pending.split(/\r?\n/);
      pending = lines.pop() || "";
      for (const line of lines) {
        if (collect)
          stdoutLines.push(line);
        options.onStdout?.(line);
      }
    }
    pending += decoder.decode();
    if (pending) {
      if (collect)
        stdoutLines.push(pending);
      options.onStdout?.(pending);
    }
  };
  const stderrPromise = new Response(process2.stderr).text();
  await Promise.all([readStream(process2.stdout, true), process2.exited]);
  const stderr = await stderrPromise;
  if (process2.exitCode !== 0) {
    const detail = stderr.trim() || stdoutLines.join(`
`).trim();
    if (process2.exitCode === 127 || detail.includes("ENOENT")) {
      throw new YtDlpError("yt-dlp was not found. Install it and ensure it is available on PATH.", detail);
    }
    throw new YtDlpError(lastUsefulLine(detail) || `yt-dlp exited with code ${process2.exitCode}`, detail);
  }
  return stdoutLines.join(`
`);
}
function spawnYtDlp(binary, args) {
  return Bun.spawn([binary, ...args], {
    stdout: "pipe",
    stderr: "pipe"
  });
}
function processEnvBinary() {
  return process.env.YT_DLP_BINARY || "yt-dlp";
}
function lastUsefulLine(output) {
  const lines = output.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const error = [...lines].reverse().find((line) => line.startsWith("ERROR:"));
  return (error || lines.at(-1) || "").replace(/^ERROR:\s*/, "");
}
async function checkYtDlp(binary) {
  return (await run(["--version"], { binary })).trim();
}
async function inspectMedia(url, binary) {
  const output = await run([
    "--dump-single-json",
    "--skip-download",
    "--no-playlist",
    "--no-warnings",
    url
  ], { binary });
  try {
    return JSON.parse(output);
  } catch {
    throw new YtDlpError("yt-dlp returned invalid metadata.", output);
  }
}
async function downloadMedia(url, formatId, outputDirectory, onProgress, binary) {
  const destination = resolve(outputDirectory);
  await mkdir(destination, { recursive: true });
  let filepath;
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
    url
  ], {
    binary,
    onStdout(line) {
      if (line.startsWith("__YTDLP_FILE__:"))
        filepath = line.slice("__YTDLP_FILE__:".length).trim();
      if (line.startsWith("__YTDLP_PROGRESS__:")) {
        const [percent, speed, eta] = line.slice("__YTDLP_PROGRESS__:".length).split("|");
        onProgress?.({ percent: percent?.trim(), speed: speed?.trim(), eta: eta?.trim() });
      }
    }
  });
  return { filepath };
}

// src/app.tsx
var colors = {
  cyan: "#5eead4",
  blue: "#60a5fa",
  muted: "#94a3b8",
  panel: "#111827",
  red: "#fb7185",
  green: "#4ade80",
  yellow: "#facc15"
};
function App(props) {
  const renderer = useRenderer();
  const [screen, setScreen] = createSignal("starting");
  const [version, setVersion] = createSignal("");
  const [url, setUrl] = createSignal("");
  const [info, setInfo] = createSignal();
  const [error, setError] = createSignal("");
  const [progress, setProgress] = createSignal({});
  const [filepath, setFilepath] = createSignal("");
  const options = createMemo(() => downloadableFormats(info()?.formats || []).map((format) => ({
    name: formatLabel(format),
    description: `${format.protocol || "unknown protocol"} \xB7 ${format.acodec === "none" ? "audio merged automatically" : "audio included"}`,
    value: format
  })));
  onMount(async () => {
    try {
      setVersion(await checkYtDlp(props.binary));
      setScreen("url");
    } catch (cause) {
      fail(cause);
    }
  });
  useKeyboard((key) => {
    if (key.ctrl && key.name === "c")
      renderer.destroy();
    if (key.name !== "escape")
      return;
    if (screen() === "formats" || screen() === "done" || screen() === "error") {
      setInfo(undefined);
      setError("");
      setScreen("url");
    } else if (screen() !== "checking" && screen() !== "downloading") {
      renderer.destroy();
    }
  });
  async function inspect(value) {
    const cleanUrl = value.trim();
    if (!cleanUrl)
      return;
    setUrl(cleanUrl);
    setScreen("checking");
    setError("");
    try {
      const result = await inspectMedia(cleanUrl, props.binary);
      setInfo(result);
      if (downloadableFormats(result.formats || []).length === 0)
        throw new Error("No downloadable video formats were returned.");
      setScreen("formats");
    } catch (cause) {
      fail(cause);
    }
  }
  async function download(option) {
    const format = option?.value;
    if (!format || screen() !== "formats")
      return;
    setScreen("downloading");
    setProgress({
      percent: "0%",
      speed: "starting",
      eta: "--"
    });
    try {
      const result = await downloadMedia(url(), format.format_id, props.outputDirectory, setProgress, props.binary);
      setFilepath(result.filepath || props.outputDirectory);
      setScreen("done");
    } catch (cause) {
      fail(cause);
    }
  }
  function fail(cause) {
    setError(cause instanceof Error ? cause.message : String(cause));
    setScreen("error");
  }
  return (() => {
    var _el$ = _$createElement("box"), _el$2 = _$createElement("box"), _el$3 = _$createElement("text"), _el$4 = _$createElement("strong"), _el$6 = _$createTextNode(` `), _el$7 = _$createElement("span"), _el$9 = _$createElement("text"), _el$40 = _$createElement("box"), _el$41 = _$createElement("text"), _el$43 = _$createElement("text");
    _$insertNode(_el$, _el$2);
    _$insertNode(_el$, _el$40);
    _$setProp(_el$, "flexDirection", "column");
    _$setProp(_el$, "width", "100%");
    _$setProp(_el$, "height", "100%");
    _$setProp(_el$, "backgroundColor", "#090d16");
    _$setProp(_el$, "padding", 1);
    _$setProp(_el$, "gap", 1);
    _$insertNode(_el$2, _el$3);
    _$insertNode(_el$2, _el$9);
    _$setProp(_el$2, "flexDirection", "row");
    _$setProp(_el$2, "justifyContent", "space-between");
    _$insertNode(_el$3, _el$4);
    _$insertNode(_el$3, _el$6);
    _$insertNode(_el$3, _el$7);
    _$insertNode(_el$4, _$createTextNode(`YT-DLP TESTER`));
    _$insertNode(_el$7, _$createTextNode(`local terminal edition`));
    _$insert(_el$9, (() => {
      var _c$ = _$memo(() => !!version());
      return () => _c$() ? `yt-dlp ${version()}` : "checking yt-dlp\u2026";
    })());
    _$insert(_el$, _$createComponent(Show, {
      get when() {
        return screen() === "starting";
      },
      get children() {
        return _$createComponent(Panel, {
          title: "Starting",
          get children() {
            var _el$0 = _$createElement("text");
            _$insertNode(_el$0, _$createTextNode(`Checking the local yt-dlp installation\u2026`));
            _$effect((_$p) => _$setProp(_el$0, "fg", colors.muted, _$p));
            return _el$0;
          }
        });
      }
    }), _el$40);
    _$insert(_el$, _$createComponent(Show, {
      get when() {
        return screen() === "url";
      },
      get children() {
        return _$createComponent(Panel, {
          title: "Inspect media",
          get children() {
            return [(() => {
              var _el$10 = _$createElement("text");
              _$insertNode(_el$10, _$createTextNode(`Paste a URL supported by yt-dlp, then press Enter.`));
              _$setProp(_el$10, "fg", "#e2e8f0");
              return _el$10;
            })(), (() => {
              var _el$12 = _$createElement("input");
              _$setProp(_el$12, "focused", true);
              _$setProp(_el$12, "width", "100%");
              _$setProp(_el$12, "placeholder", "https://www.youtube.com/watch?v=\u2026");
              _$setProp(_el$12, "onInput", setUrl);
              _$setProp(_el$12, "onSubmit", inspect);
              _$setProp(_el$12, "backgroundColor", "#172033");
              _$setProp(_el$12, "focusedBackgroundColor", "#1e293b");
              _$setProp(_el$12, "textColor", "#f8fafc");
              _$effect((_p$) => {
                var _v$ = url(), _v$2 = colors.cyan;
                _v$ !== _p$.e && (_p$.e = _$setProp(_el$12, "value", _v$, _p$.e));
                _v$2 !== _p$.t && (_p$.t = _$setProp(_el$12, "cursorColor", _v$2, _p$.t));
                return _p$;
              }, {
                e: undefined,
                t: undefined
              });
              return _el$12;
            })(), (() => {
              var _el$13 = _$createElement("text"), _el$14 = _$createTextNode(`Downloads: `);
              _$insertNode(_el$13, _el$14);
              _$insert(_el$13, () => props.outputDirectory, null);
              _$effect((_$p) => _$setProp(_el$13, "fg", colors.muted, _$p));
              return _el$13;
            })()];
          }
        });
      }
    }), _el$40);
    _$insert(_el$, _$createComponent(Show, {
      get when() {
        return screen() === "checking";
      },
      get children() {
        return _$createComponent(Panel, {
          title: "Inspecting",
          get children() {
            var _el$15 = _$createElement("text");
            _$insertNode(_el$15, _$createTextNode(`Reading metadata and available formats\u2026`));
            _$effect((_$p) => _$setProp(_el$15, "fg", colors.yellow, _$p));
            return _el$15;
          }
        });
      }
    }), _el$40);
    _$insert(_el$, _$createComponent(Show, {
      get when() {
        return _$memo(() => screen() === "formats")() && info();
      },
      get children() {
        return _$createComponent(Panel, {
          get title() {
            return info().title;
          },
          grow: 1,
          get children() {
            return [(() => {
              var _el$17 = _$createElement("text"), _el$18 = _$createTextNode(` \xB7 `), _el$19 = _$createTextNode(` \xB7 `), _el$20 = _$createTextNode(` video formats`);
              _$insertNode(_el$17, _el$18);
              _$insertNode(_el$17, _el$19);
              _$insertNode(_el$17, _el$20);
              _$insert(_el$17, () => info().uploader || info().extractor || "unknown source", _el$18);
              _$insert(_el$17, () => formatDuration(info().duration), _el$19);
              _$insert(_el$17, () => options().length, _el$20);
              _$effect((_$p) => _$setProp(_el$17, "fg", colors.muted, _$p));
              return _el$17;
            })(), (() => {
              var _el$21 = _$createElement("text");
              _$insertNode(_el$21, _$createTextNode(`Choose a format. Enter downloads it and merges the best available audio.`));
              _$setProp(_el$21, "fg", "#e2e8f0");
              return _el$21;
            })(), (() => {
              var _el$23 = _$createElement("select");
              _$setProp(_el$23, "focused", true);
              _$setProp(_el$23, "flexGrow", 1);
              _$setProp(_el$23, "onSelect", (_, option) => void download(option));
              _$setProp(_el$23, "textColor", "#cbd5e1");
              _$setProp(_el$23, "selectedBackgroundColor", "#164e63");
              _$setProp(_el$23, "selectedTextColor", "#ecfeff");
              _$setProp(_el$23, "descriptionColor", "#64748b");
              _$setProp(_el$23, "selectedDescriptionColor", "#a5f3fc");
              _$setProp(_el$23, "showScrollIndicator", true);
              _$setProp(_el$23, "wrapSelection", true);
              _$effect((_p$) => {
                var _v$3 = options(), _v$4 = colors.panel, _v$5 = colors.panel;
                _v$3 !== _p$.e && (_p$.e = _$setProp(_el$23, "options", _v$3, _p$.e));
                _v$4 !== _p$.t && (_p$.t = _$setProp(_el$23, "backgroundColor", _v$4, _p$.t));
                _v$5 !== _p$.a && (_p$.a = _$setProp(_el$23, "focusedBackgroundColor", _v$5, _p$.a));
                return _p$;
              }, {
                e: undefined,
                t: undefined,
                a: undefined
              });
              return _el$23;
            })()];
          }
        });
      }
    }), _el$40);
    _$insert(_el$, _$createComponent(Show, {
      get when() {
        return screen() === "downloading";
      },
      get children() {
        return _$createComponent(Panel, {
          title: "Downloading",
          get children() {
            return [(() => {
              var _el$24 = _$createElement("text"), _el$25 = _$createElement("strong");
              _$insertNode(_el$24, _el$25);
              _$insert(_el$25, () => progress().percent || "0%");
              _$effect((_$p) => _$setProp(_el$24, "fg", colors.green, _$p));
              return _el$24;
            })(), (() => {
              var _el$26 = _$createElement("text"), _el$27 = _$createTextNode(`Speed: `), _el$28 = _$createTextNode(` \xB7 ETA: `);
              _$insertNode(_el$26, _el$27);
              _$insertNode(_el$26, _el$28);
              _$setProp(_el$26, "fg", "#e2e8f0");
              _$insert(_el$26, () => progress().speed || "\u2014", _el$28);
              _$insert(_el$26, () => progress().eta || "\u2014", null);
              return _el$26;
            })(), (() => {
              var _el$29 = _$createElement("text");
              _$insertNode(_el$29, _$createTextNode(`Downloading locally and merging with ffmpeg\u2026`));
              _$effect((_$p) => _$setProp(_el$29, "fg", colors.muted, _$p));
              return _el$29;
            })()];
          }
        });
      }
    }), _el$40);
    _$insert(_el$, _$createComponent(Show, {
      get when() {
        return screen() === "done";
      },
      get children() {
        return _$createComponent(Panel, {
          title: "Complete",
          get borderColor() {
            return colors.green;
          },
          get children() {
            return [(() => {
              var _el$31 = _$createElement("text"), _el$32 = _$createElement("strong");
              _$insertNode(_el$31, _el$32);
              _$insertNode(_el$32, _$createTextNode(`Download finished.`));
              _$effect((_$p) => _$setProp(_el$31, "fg", colors.green, _$p));
              return _el$31;
            })(), (() => {
              var _el$34 = _$createElement("text");
              _$setProp(_el$34, "fg", "#e2e8f0");
              _$insert(_el$34, filepath);
              return _el$34;
            })(), (() => {
              var _el$35 = _$createElement("text");
              _$insertNode(_el$35, _$createTextNode(`Press Esc to inspect another URL.`));
              _$effect((_$p) => _$setProp(_el$35, "fg", colors.muted, _$p));
              return _el$35;
            })()];
          }
        });
      }
    }), _el$40);
    _$insert(_el$, _$createComponent(Show, {
      get when() {
        return screen() === "error";
      },
      get children() {
        return _$createComponent(Panel, {
          title: "Something went wrong",
          get borderColor() {
            return colors.red;
          },
          get children() {
            return [(() => {
              var _el$37 = _$createElement("text");
              _$insert(_el$37, error);
              _$effect((_$p) => _$setProp(_el$37, "fg", colors.red, _$p));
              return _el$37;
            })(), (() => {
              var _el$38 = _$createElement("text");
              _$insertNode(_el$38, _$createTextNode(`Press Esc to try another URL.`));
              _$effect((_$p) => _$setProp(_el$38, "fg", colors.muted, _$p));
              return _el$38;
            })()];
          }
        });
      }
    }), _el$40);
    _$insertNode(_el$40, _el$41);
    _$insertNode(_el$40, _el$43);
    _$setProp(_el$40, "flexDirection", "row");
    _$setProp(_el$40, "justifyContent", "space-between");
    _$insertNode(_el$41, _$createTextNode(`\u2191\u2193 navigate \xB7 Enter select \xB7 Esc back`));
    _$insertNode(_el$43, _$createTextNode(`Ctrl+C quit`));
    _$effect((_p$) => {
      var _v$6 = colors.cyan, _v$7 = {
        fg: colors.muted
      }, _v$8 = colors.muted, _v$9 = colors.muted, _v$0 = colors.muted;
      _v$6 !== _p$.e && (_p$.e = _$setProp(_el$3, "fg", _v$6, _p$.e));
      _v$7 !== _p$.t && (_p$.t = _$setProp(_el$7, "style", _v$7, _p$.t));
      _v$8 !== _p$.a && (_p$.a = _$setProp(_el$9, "fg", _v$8, _p$.a));
      _v$9 !== _p$.o && (_p$.o = _$setProp(_el$41, "fg", _v$9, _p$.o));
      _v$0 !== _p$.i && (_p$.i = _$setProp(_el$43, "fg", _v$0, _p$.i));
      return _p$;
    }, {
      e: undefined,
      t: undefined,
      a: undefined,
      o: undefined,
      i: undefined
    });
    return _el$;
  })();
}
function Panel(props) {
  return (() => {
    var _el$45 = _$createElement("box");
    _$setProp(_el$45, "border", true);
    _$setProp(_el$45, "borderStyle", "rounded");
    _$setProp(_el$45, "flexDirection", "column");
    _$setProp(_el$45, "padding", 1);
    _$setProp(_el$45, "gap", 1);
    _$insert(_el$45, () => props.children);
    _$effect((_p$) => {
      var _v$1 = props.title, _v$10 = props.borderColor || colors.blue, _v$11 = colors.panel, _v$12 = props.grow || 0;
      _v$1 !== _p$.e && (_p$.e = _$setProp(_el$45, "title", _v$1, _p$.e));
      _v$10 !== _p$.t && (_p$.t = _$setProp(_el$45, "borderColor", _v$10, _p$.t));
      _v$11 !== _p$.a && (_p$.a = _$setProp(_el$45, "backgroundColor", _v$11, _p$.a));
      _v$12 !== _p$.o && (_p$.o = _$setProp(_el$45, "flexGrow", _v$12, _p$.o));
      return _p$;
    }, {
      e: undefined,
      t: undefined,
      a: undefined,
      o: undefined
    });
    return _el$45;
  })();
}

// src/index.tsx
var options;
try {
  options = parseArgs(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  console.error("Run yt-dlp-tester --help for usage.");
  process.exit(2);
}
if (options.help) {
  console.log(HELP);
  process.exit(0);
}
await render(() => _$createComponent2(App, {
  get outputDirectory() {
    return options.output;
  },
  get binary() {
    return options.binary;
  }
}), {
  targetFps: 30,
  exitOnCtrlC: false
});

//# debugId=B7D5E72977CE640C64756E2164756E21
