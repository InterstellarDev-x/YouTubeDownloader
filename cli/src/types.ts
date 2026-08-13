export interface MediaFormat {
  format_id: string
  ext?: string
  resolution?: string
  format_note?: string
  width?: number
  height?: number
  fps?: number
  vcodec?: string
  acodec?: string
  filesize?: number
  filesize_approx?: number
  protocol?: string
}

export interface MediaInfo {
  id: string
  title: string
  webpage_url?: string
  duration?: number
  uploader?: string
  extractor?: string
  formats: MediaFormat[]
}

export interface ProgressUpdate {
  percent?: string
  speed?: string
  eta?: string
}

export interface DownloadResult {
  filepath?: string
}
