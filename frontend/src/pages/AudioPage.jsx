import { Link, useLocation } from "react-router-dom";

export default function AudioPage() {
  const location = useLocation();
  const result = location.state?.result;
  const sourceUrl = location.state?.sourceUrl;

  if (!result) {
    return (
      <div style={{ maxWidth: 760, margin: "40px auto", fontFamily: "system-ui, sans-serif", padding: "0 16px" }}>
        <p>No data to show — run a check first.</p>
        <Link to="/">&larr; Back to check page</Link>
      </div>
    );
  }

  // Anything with an audio track at all: muxed (video+audio) or audio-only.
  const withAudio = (result.formats || []).filter(
    (f) => f.url && f.acodec && f.acodec !== "none"
  );

  const directPlayable = withAudio.filter((f) => f.protocol === "https");
  const manifestBased = withAudio.filter((f) => f.protocol !== "https");

  const muxed = directPlayable.filter((f) => f.vcodec && f.vcodec !== "none");
  const audioOnly = directPlayable.filter((f) => !f.vcodec || f.vcodec === "none");

  return (
    <div style={{ maxWidth: 1000, margin: "40px auto", fontFamily: "system-ui, sans-serif", padding: "0 16px" }}>
      <Link to="/">&larr; Back to check page</Link>
      <h1>All resolved audio</h1>
      <p style={{ color: "#555" }}>
        Source: <code>{sourceUrl}</code>
        <br />
        Everything here has a real audio track resolvable and directly
        fetchable right now &mdash; this is the same extraction path
        "YouTube to MP3"-style tools use, since audio-only is usually{" "}
        <em>easier</em> to grab than video (smaller files, always has a
        muxed-with-audio option, no picture quality to choose).
        Players below use <code>autoPlay=false</code> / <code>preload="none"</code>.
      </p>

      {withAudio.length === 0 && <p>No formats with an audio track were found.</p>}

      {audioOnly.length > 0 && (
        <>
          <h2 style={{ fontSize: 16, marginTop: 32, color: "#c0392b" }}>
            Audio only (this is what "convert to mp3" tools extract)
          </h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 12 }}>
            {audioOnly.map((f, i) => (
              <div key={i} style={{ border: "1px solid #ddd", borderRadius: 8, padding: 12 }}>
                <p style={{ fontSize: 13, marginBottom: 8 }}>
                  <strong>{f.format_id}</strong> &middot; {f.ext} &middot; {f.acodec}
                  {f.filesize_approx ? ` · ~${Math.round(f.filesize_approx / 1024 / 1024)}MB` : ""}
                  &middot; protocol: {f.protocol}
                </p>
                <audio src={f.url} controls autoPlay={false} preload="none" style={{ width: "100%" }} />
              </div>
            ))}
          </div>
        </>
      )}

      {muxed.length > 0 && (
        <>
          <h2 style={{ fontSize: 16, marginTop: 32, color: "#1a7f37" }}>
            Video + audio together (muxed)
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
                <video src={f.url} controls autoPlay={false} preload="none" style={{ width: "100%", background: "#000" }} />
              </div>
            ))}
          </div>
        </>
      )}

      {manifestBased.length > 0 && (
        <>
          <h2 style={{ fontSize: 16, marginTop: 32 }}>
            Manifest-based audio (HLS/DASH — resolved, needs hls.js/dash.js to actually play)
          </h2>
          <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 12, fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid #ccc" }}>
                <th>format_id</th>
                <th>ext</th>
                <th>acodec</th>
                <th>protocol</th>
                <th>url</th>
              </tr>
            </thead>
            <tbody>
              {manifestBased.map((f, i) => (
                <tr key={i} style={{ borderBottom: "1px solid #eee" }}>
                  <td>{f.format_id}</td>
                  <td>{f.ext}</td>
                  <td>{f.acodec}</td>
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
