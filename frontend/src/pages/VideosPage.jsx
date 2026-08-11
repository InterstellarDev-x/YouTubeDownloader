import { useState } from "react";
import { Link, useLocation } from "react-router-dom";

function MergeButton({ sourceUrl, formatId, useHomeProxy }) {
  const [status, setStatus] = useState("idle"); // idle | loading | done | error
  const [mediaPath, setMediaPath] = useState(null);
  const [error, setError] = useState(null);

  async function handleMerge() {
    setStatus("loading");
    setError(null);
    try {
      const res = await fetch("/api/merge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: sourceUrl, format_id: formatId, use_home_proxy: !!useHomeProxy }),
      });
      if (!res.ok) {
        const detail = await res.text();
        throw new Error(detail);
      }
      const data = await res.json();
      setMediaPath(data.media_path);
      setStatus("done");
    } catch (err) {
      setError(err.message);
      setStatus("error");
    }
  }

  if (status === "done" && mediaPath) {
    return (
      <video
        src={mediaPath}
        controls
        autoPlay={false}
        preload="none"
        style={{ width: "100%", background: "#000", marginTop: 8 }}
      />
    );
  }

  return (
    <div style={{ marginTop: 8 }}>
      <button onClick={handleMerge} disabled={status === "loading"} style={{ fontSize: 12, padding: "4px 10px" }}>
        {status === "loading" ? "Merging on server (ffmpeg)..." : "Merge with audio (ffmpeg) →"}
      </button>
      {status === "error" && (
        <p style={{ fontSize: 12, color: "#c0392b", marginTop: 4 }}>{error}</p>
      )}
    </div>
  );
}

export default function VideosPage() {
  const location = useLocation();
  const result = location.state?.result;
  const sourceUrl = location.state?.sourceUrl;
  const useHomeProxy = location.state?.useHomeProxy;

  if (!result) {
    return (
      <div style={{ maxWidth: 760, margin: "40px auto", fontFamily: "system-ui, sans-serif", padding: "0 16px" }}>
        <p>No data to show — run a check first.</p>
        <Link to="/">&larr; Back to check page</Link>
      </div>
    );
  }

  // Only real video tracks: has a fetchable URL and an actual video codec
  // (skips storyboard/mhtml thumbnail sheets and audio-only tracks).
  const allVideoFormats = (result.formats || []).filter(
    (f) => f.url && f.vcodec && f.vcodec !== "none"
  );

  // Plain <video src> only understands single-file sources natively in every
  // browser. HLS (m3u8) / DASH manifests need hls.js/dash.js to play outside
  // Safari, so we render those as text info instead of a broken player.
  const directPlayable = allVideoFormats.filter((f) => f.protocol === "https");

  // YouTube only keeps audio+video together ("muxed") in old, low-quality
  // formats — anything HD is video-only, with audio served as a *separate*
  // stream the real player mixes client-side. Only muxed ones will have sound
  // when played directly like this.
  const muxed = directPlayable.filter((f) => f.acodec && f.acodec !== "none");
  const videoOnly = directPlayable.filter((f) => !f.acodec || f.acodec === "none");
  const manifestBased = allVideoFormats.filter((f) => f.protocol !== "https");

  return (
    <div style={{ maxWidth: 1000, margin: "40px auto", fontFamily: "system-ui, sans-serif", padding: "0 16px" }}>
      <Link to="/">&larr; Back to check page</Link>
      <h1>All resolved video qualities</h1>
      <p style={{ color: "#555" }}>
        Source: <code>{sourceUrl}</code>
        <br />
        Each player below is embedded with <code>autoPlay=false</code> and{" "}
        <code>preload="none"</code> &mdash; nothing streams or buffers until
        you press play yourself. This just proves each resolved URL is a
        real, directly embeddable video source.
      </p>

      {allVideoFormats.length === 0 && (
        <p>No embeddable video-only/muxed formats were found in this result.</p>
      )}

      {muxed.length > 0 && (
        <>
          <h2 style={{ fontSize: 16, marginTop: 32, color: "#1a7f37" }}>
            Has sound (video + audio in one file)
          </h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
              gap: 20,
              marginTop: 12,
            }}
          >
            {muxed.map((f, i) => (
              <div key={i} style={{ border: "1px solid #ddd", borderRadius: 8, padding: 12 }}>
                <p style={{ fontSize: 13, marginBottom: 8 }}>
                  <strong>{f.format_id}</strong> &middot; {f.resolution || "?"} &middot; {f.ext} &middot; {f.vcodec} + {f.acodec}
                  <br />
                  protocol: {f.protocol}
                </p>
                <video
                  src={f.url}
                  controls
                  autoPlay={false}
                  preload="none"
                  style={{ width: "100%", background: "#000" }}
                />
              </div>
            ))}
          </div>
        </>
      )}

      {videoOnly.length > 0 && (
        <>
          <h2 style={{ fontSize: 16, marginTop: 32 }}>
            Video only, no sound (HD tracks — audio is a separate stream)
          </h2>
          <p style={{ fontSize: 13, color: "#555" }}>
            Click "Merge with audio" on any of these to have the server
            actually fetch this video track + the best audio track and
            combine them with ffmpeg into one real file &mdash; the same
            thing a "Download 1080p" button on a downloader site does. This
            one writes an actual file to the server (auto-deleted after 15
            minutes).
          </p>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
              gap: 20,
              marginTop: 12,
            }}
          >
            {videoOnly.map((f, i) => (
              <div key={i} style={{ border: "1px solid #ddd", borderRadius: 8, padding: 12 }}>
                <p style={{ fontSize: 13, marginBottom: 8 }}>
                  <strong>{f.format_id}</strong> &middot; {f.resolution || "?"} &middot; {f.ext} &middot; {f.vcodec} (no audio)
                  <br />
                  protocol: {f.protocol}
                </p>
                <video
                  src={f.url}
                  controls
                  autoPlay={false}
                  preload="none"
                  style={{ width: "100%", background: "#000" }}
                />
                <MergeButton sourceUrl={sourceUrl} formatId={f.format_id} useHomeProxy={useHomeProxy} />
              </div>
            ))}
          </div>
        </>
      )}

      {manifestBased.length > 0 && (
        <>
          <h2 style={{ fontSize: 16, marginTop: 32 }}>
            Manifest-based (HLS/DASH — resolved, but needs hls.js/dash.js or Safari to actually play)
          </h2>
          <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 12, fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid #ccc" }}>
                <th>format_id</th>
                <th>resolution</th>
                <th>ext</th>
                <th>vcodec</th>
                <th>protocol</th>
                <th>url</th>
              </tr>
            </thead>
            <tbody>
              {manifestBased.map((f, i) => (
                <tr key={i} style={{ borderBottom: "1px solid #eee" }}>
                  <td>{f.format_id}</td>
                  <td>{f.resolution}</td>
                  <td>{f.ext}</td>
                  <td>{f.vcodec}</td>
                  <td>{f.protocol}</td>
                  <td style={{ maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    <a href={f.url} target="_blank" rel="noreferrer">{f.url}</a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
