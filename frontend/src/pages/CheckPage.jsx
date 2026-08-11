import { useState } from "react";
import { useNavigate } from "react-router-dom";

// Relative — nginx proxies /api/* to the backend on the same origin,
// both locally (vite dev proxy) and in production.
const API_BASE = "";

export default function CheckPage() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [useHomeProxy, setUseHomeProxy] = useState(false);
  const navigate = useNavigate();

  async function handleCheck(e) {
    e.preventDefault();
    if (!url.trim()) return;

    setLoading(true);
    setResult(null);
    setError(null);

    try {
      const res = await fetch(`${API_BASE}/api/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, use_home_proxy: useHomeProxy }),
      });
      if (!res.ok) {
        const detail = await res.text();
        throw new Error(`Server error: ${detail}`);
      }
      const data = await res.json();
      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function viewVideos() {
    navigate("/videos", { state: { result, sourceUrl: url, useHomeProxy } });
  }

  function viewAudio() {
    navigate("/audio", { state: { result, sourceUrl: url, useHomeProxy } });
  }

  return (
    <div style={{ maxWidth: 760, margin: "40px auto", fontFamily: "system-ui, sans-serif", padding: "0 16px" }}>
      <h1>yt-dlp extraction tester</h1>
      <p style={{ color: "#555" }}>
        Paste a page URL (e.g. a page on your own site). This runs yt-dlp's
        extractor in "simulate" mode only &mdash; it never downloads or saves
        the actual video file, it just reports whether a media URL could be
        resolved.
      </p>

      <form onSubmit={handleCheck} style={{ display: "flex", gap: 8, margin: "20px 0" }}>
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://yoursite.com/video/123"
          style={{ flex: 1, padding: "10px 12px", fontSize: 14 }}
        />
        <button type="submit" disabled={loading} style={{ padding: "10px 20px", fontSize: 14 }}>
          {loading ? "Checking..." : "Check"}
        </button>
      </form>

      <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#555", marginTop: -12, marginBottom: 20 }}>
        <input
          type="checkbox"
          checked={useHomeProxy}
          onChange={(e) => setUseHomeProxy(e.target.checked)}
        />
        Route through home IP (requires the <code>ssh -R 1080</code> dev tunnel to be open) —
        use this if a YouTube URL fails with "Sign in to confirm you're not a bot"
      </label>

      {error && (
        <div style={{ background: "#fee", border: "1px solid #f99", padding: 12, borderRadius: 6, marginBottom: 16 }}>
          {error}
        </div>
      )}

      {result && (
        <div style={{ border: "1px solid #ddd", borderRadius: 8, padding: 16 }}>
          {result.extractable ? (
            <>
              <p style={{ fontWeight: 600, color: "#c0392b" }}>
                ⚠ Extractable — yt-dlp resolved this via extractor: {result.extractor_used}
              </p>
              <p><strong>Title:</strong> {result.title || "(none)"}</p>
              <p><strong>Duration:</strong> {result.duration ?? "unknown"}s</p>
              <p><strong>Formats found:</strong> {result.format_count}</p>

              <button onClick={viewVideos} style={{ padding: "8px 16px", fontSize: 14, marginTop: 8 }}>
                View all quality formats &rarr;
              </button>{" "}
              <button onClick={viewAudio} style={{ padding: "8px 16px", fontSize: 14, marginTop: 8 }}>
                View audio formats &rarr;
              </button>

              {result.format_count > 0 && (
                <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 16, fontSize: 13 }}>
                  <thead>
                    <tr style={{ textAlign: "left", borderBottom: "1px solid #ccc" }}>
                      <th>format_id</th>
                      <th>ext</th>
                      <th>resolution</th>
                      <th>vcodec</th>
                      <th>acodec</th>
                      <th>protocol</th>
                      <th>direct url?</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.formats.map((f, i) => (
                      <tr key={i} style={{ borderBottom: "1px solid #eee" }}>
                        <td>{f.format_id}</td>
                        <td>{f.ext}</td>
                        <td>{f.resolution}</td>
                        <td>{f.vcodec}</td>
                        <td>{f.acodec}</td>
                        <td>{f.protocol}</td>
                        <td>{f.has_direct_url ? "yes" : "no"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          ) : (
            <p style={{ fontWeight: 600, color: "#27ae60" }}>
              ✅ Not extractable — yt-dlp could not resolve a media URL.
              <br />
              <span style={{ fontWeight: 400, fontSize: 13, color: "#555" }}>{result.error}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
