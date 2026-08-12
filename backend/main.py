"""
Diagnostic tool: checks whether yt-dlp's generic/site extractors can pull a
playable media URL out of a given page. Used to test our own site's
resistance to scraping, not to actually harvest video files.

/api/check only ever runs extract_info(download=False) — never downloads.
/api/merge is the one exception: it actually downloads a video-only +
audio-only stream and merges them with ffmpeg, to demonstrate exactly what a
real "download 1080p" tool produces. Output files are temporary and swept on
a timer.
"""
import time
import uuid
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
import yt_dlp

app = FastAPI(title="yt-dlp extraction tester")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

DOWNLOAD_DIR = Path(__file__).parent / "downloads"
DOWNLOAD_DIR.mkdir(exist_ok=True)
MAX_FILE_AGE_SECONDS = 15 * 60

app.mount("/api/media", StaticFiles(directory=str(DOWNLOAD_DIR)), name="media")


def cleanup_old_files():
    cutoff = time.time() - MAX_FILE_AGE_SECONDS
    for f in DOWNLOAD_DIR.iterdir():
        if f.is_file() and f.stat().st_mtime < cutoff:
            f.unlink(missing_ok=True)



# Set when a reverse SSH tunnel (`ssh -R 1080 ...`) is currently open from a
# dev machine back to this server. When a request opts in via
# `use_home_proxy`, yt-dlp's traffic is routed through it — the request
# still runs and merges here, but exits YouTube-facing through whichever
# machine holds the tunnel open, not this server's own (flagged) IP.
HOME_PROXY = "socks5h://127.0.0.1:1080"

# Netscape-format cookies exported from a real, logged-in YouTube session
# (a secondary/throwaway account, not a primary one). A request carrying
# valid session cookies reads as "real logged-in human" to YouTube
# regardless of which IP it comes from — the durable fix for the
# IP-reputation bot wall, vs. the reverse-tunnel workaround which only
# lasts as long as a dev machine keeps it open. Never committed to git —
# this file is a credential, equivalent to a password.
COOKIES_FILE = Path(__file__).parent / "cookies.txt"


def apply_auth_opts(ydl_opts: dict, use_home_proxy: bool):
    if use_home_proxy:
        ydl_opts["proxy"] = HOME_PROXY
    if COOKIES_FILE.exists():
        ydl_opts["cookiefile"] = str(COOKIES_FILE)


class CheckRequest(BaseModel):
    url: str
    use_home_proxy: bool = False


class MergeRequest(BaseModel):
    url: str
    format_id: str
    use_home_proxy: bool = False


def summarize_format(f: dict) -> dict:
    return {
        "format_id": f.get("format_id"),
        "ext": f.get("ext"),
        "resolution": f.get("resolution") or f.get("format_note"),
        "vcodec": f.get("vcodec"),
        "acodec": f.get("acodec"),
        "filesize_approx": f.get("filesize") or f.get("filesize_approx"),
        "protocol": f.get("protocol"),
        "has_direct_url": bool(f.get("url")),
        "url": f.get("url"),
    }


@app.post("/api/check")
def check(req: CheckRequest):
    ydl_opts = {
        "quiet": True,
        "no_warnings": True,
        "skip_download": True,
        "simulate": True,
        "noplaylist": True,
    }
    apply_auth_opts(ydl_opts, req.use_home_proxy)

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(req.url, download=False)
    except yt_dlp.utils.DownloadError as e:
        return {
            "extractable": False,
            "extractor_used": None,
            "error": str(e),
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    formats = info.get("formats") or []

    return {
        "extractable": True,
        "extractor_used": info.get("extractor") or info.get("extractor_key"),
        "title": info.get("title"),
        "duration": info.get("duration"),
        "format_count": len(formats),
        "formats": [summarize_format(f) for f in formats],
        "is_live": info.get("is_live"),
        "webpage_url": info.get("webpage_url"),
    }


@app.post("/api/merge")
def merge(req: MergeRequest):
    cleanup_old_files()

    file_id = uuid.uuid4().hex
    outtmpl = str(DOWNLOAD_DIR / f"{file_id}.%(ext)s")

    ydl_opts = {
        "quiet": True,
        "no_warnings": True,
        "noplaylist": True,
        "format": f"{req.format_id}+bestaudio/best",
        "outtmpl": outtmpl,
        "merge_output_format": "mp4",
    }
    apply_auth_opts(ydl_opts, req.use_home_proxy)

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(req.url, download=True)
    except yt_dlp.utils.DownloadError as e:
        raise HTTPException(status_code=400, detail=str(e))

    matches = sorted(DOWNLOAD_DIR.glob(f"{file_id}.*"))
    if not matches:
        raise HTTPException(status_code=500, detail="Merge produced no output file")

    output = matches[0]
    return {
        "title": info.get("title"),
        "format_id": req.format_id,
        "size_bytes": output.stat().st_size,
        "media_path": f"/api/media/{output.name}",
    }


@app.get("/api/yt-dlp-version")
def version():
    return {"version": yt_dlp.version.__version__}


@app.get("/api/auth-status")
def auth_status():
    return {"cookies_configured": COOKIES_FILE.exists()}
