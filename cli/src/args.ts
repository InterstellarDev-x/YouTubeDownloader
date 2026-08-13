export interface CliOptions {
  output: string
  binary?: string
  help: boolean
}

export function parseArgs(args: string[]): CliOptions {
  const options: CliOptions = { output: process.cwd(), help: false }
  for (let index = 0; index < args.length; index++) {
    const arg = args[index]
    if (arg === "--help" || arg === "-h") options.help = true
    else if (arg === "--output" || arg === "-o") options.output = requireValue(args, ++index, arg)
    else if (arg === "--yt-dlp") options.binary = requireValue(args, ++index, arg)
    else throw new Error(`Unknown option: ${arg}`)
  }
  return options
}

function requireValue(args: string[], index: number, option: string): string {
  const value = args[index]
  if (!value) throw new Error(`${option} requires a value`)
  return value
}

export const HELP = `yt-dlp-tester [options]

Interactive terminal UI that runs yt-dlp locally.

Options:
  -o, --output <directory>  Download destination (default: current directory)
      --yt-dlp <path>       Custom yt-dlp executable
  -h, --help                Show this help
`
