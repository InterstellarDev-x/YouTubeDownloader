# Video download protection — findings & defenses

Reference doc from testing `~/yt-dlp-tester/` against YouTube and (pending) our own
site. Each defense below is ranked by effort vs. what it actually stops, based on
what we've empirically confirmed with this tool.

## What we confirmed extraction tools actually do

- Parse the page HTML/JS for direct `<video src>` / player-config URLs, or
  replicate whatever API call the player makes (yt-dlp's "generic extractor").
- For `https`-protocol formats: one direct file, one request, done.
- For `m3u8`/DASH formats: fetch a manifest, then segments — needs `hls.js`/`dash.js`
  or native support to actually play, but the URLs are just as extractable either way.
- Audio-only extraction is *easier* than video: smaller files, always available as a
  clean `https` direct link, no quality-ladder decision. This is the "convert to mp3"
  path specifically.
- Muxed (video+audio in one file) is usually only available at low quality (YouTube:
  360p, format `18`) — HD is always video-only + audio-only split, recombined
  client-side (real players use MSE; downloaders that produce a single file merge
  with ffmpeg server-side).

## Defenses, ranked by effort → effectiveness

| Defense | Stops | Effort | Status |
|---|---|---|---|
| **Referrer/Origin check at the edge** — reject media requests whose `Referer` isn't your domain | Naive scrapers, static HTML scraping | Low | Not yet applied to own site |
| **IP-reputation / ASN blocking** — challenge or block requests from known cloud/hosting-provider ranges (AWS, Azure, GCP, DigitalOcean, Hetzner, OVH...) | Server-side downloader tools running on VPS/cloud infra (i.e. most "paste a URL" sites) | Low (block-list service, e.g. Cloudflare Bot Fight Mode / MaxMind / IPinfo ASN data) | **Confirmed working** — YouTube itself does this. Our own deployed tester (Azure IP) got hard-blocked ("Sign in to confirm you're not a bot") on a request that succeeded instantly from a home IP. Real viewers are essentially never on datacenter IPs, so this has very low false-positive risk. |
| **Short-lived signed URLs** (CloudFront/Bunny/S3 signed URLs, 30–120s TTL, tied to session/IP) | Copied/shared direct links, most generic extractors | Low–Medium | Not yet applied to own site |
| **Token-gated manifest** — real `.m3u8`/`.mpd` URL only issued via authenticated XHR from your page, not embedded in HTML | Static scraping, generic extractors | Medium | Not yet applied to own site |
| **Rotating AES-128 HLS/DASH encryption keys**, key server enforces referrer/token check | yt-dlp-class tools that grab manifests but can't fetch valid keys | Medium | Not yet applied to own site |
| **Full DRM** (Widevine/FairPlay) via Cloudflare Stream, Mux, VdoCipher, Bunny Stream DRM | Essentially all automated tools, incl. yt-dlp | Medium (mostly config) | Not yet applied to own site |
| **Bot/headless-browser detection** (Cloudflare Bot Management, DataDome, JA3/TLS fingerprinting) | Puppeteer/Playwright-based scrapers | Medium–High | Not yet applied to own site |
| **DMCA takedowns** against sites listing your domain | Compliant sites | Low effort, slow | Not yet started |

## The IP-reputation finding, in detail

Tested the exact same YouTube URL from two places:
- **Home IP (residential)**: extraction succeeded, 44 formats resolved.
- **Azure VM IP (datacenter)**: immediate failure — `Sign in to confirm you're not a bot`.

Same code, same yt-dlp version, same video. The only variable was the requesting
IP's ASN. This is strong, first-hand confirmation that IP-reputation-based blocking
is a cheap, high-signal defense: legitimate viewers of a video site are essentially
never on AWS/Azure/GCP/hosting-provider ranges, so blocking or CAPTCHA-challenging
those ranges at the edge (Cloudflare, a WAF, or a maintained ASN blocklist) should
stop most automated "paste a URL" downloader backends — which themselves typically
run on exactly this kind of cloud infrastructure — with very low risk of blocking
real users.

## Fundamental limit (repeat reminder)

If content plays in a standard browser with no DRM, it can always be captured by
something (worst case: screen recording). None of the above reaches 100% — the goal
is raising cost enough to stop mass-market/automated tools, not stopping a
determined individual.
