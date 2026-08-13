# yt-dlp-tester-cli

An interactive terminal interface built with SolidJS and OpenTUI. It runs your local `yt-dlp` installation, inspects a media URL, lists video formats, downloads the selected format, and merges the best available audio using ffmpeg.

## Requirements

- [Bun](https://bun.sh/) 1.2 or newer (runtime required by OpenTUI)
- [yt-dlp](https://github.com/yt-dlp/yt-dlp) available on `PATH`
- ffmpeg available on `PATH` for merging separate video and audio streams

## Install

Either package manager can install the command:

```bash
npm install --global yt-dlp-tester-cli
# or
bun add --global yt-dlp-tester-cli
```

Then run:

```bash
yt-dlp-tester
```

To try a local checkout:

```bash
cd cli
bun install
bun run build
bun run bin/yt-dlp-tester.js --yt-dlp ../backend/venv/bin/yt-dlp
```

## Options

```text
-o, --output <directory>  Download destination (default: current directory)
    --yt-dlp <path>       Custom yt-dlp executable
-h, --help                Show help
```

The application runs yt-dlp directly without a shell, so pasted URLs and output paths are passed as arguments rather than executed as commands.
