# Reverse SSH tunneling — from first principles

How `ssh -R 1080 -N -f ... azureuser@20.235.214.26` actually works, why it
solves our "server's IP is bot-blocked" problem, and where else this
technique shows up. Written to be understandable with zero prior networking
background.

---

## 1. What a network connection actually is

Every machine reachable on the internet has an **IP address** (like a street
address — which building). Every *service* running on that machine listens
on a **port**, a number from 0–65535 (like an apartment number — which
service inside that building; port 443 = HTTPS, port 22 = SSH, etc.).

A **connection** is a two-way pipe between `(your IP, some port)` and
`(their IP, their port)`. Whoever *initiates* the connection is the
"client"; whoever is sitting there waiting for connections is the "server."
Critically: **the destination only ever sees the IP that actually opened
the connection to it** — that's the identity it judges you by (this is
exactly the fact YouTube's bot-detection uses against us).

## 2. What a proxy is

A proxy is a middleman: instead of A connecting directly to B, A connects to
P, and P connects to B *on A's behalf*. B then only ever sees P's identity,
never A's.

Analogy: you want to buy something from a shop that only ships to a certain
country. You ask a friend who lives there to buy it and forward it to you.
The shop only ever sees your friend's address on the order — that's the
whole trick, and it's exactly what we needed: get YouTube to see a
residential IP instead of the datacenter one.

## 3. What SSH actually is, underneath "remote login"

SSH is usually described as "a way to log into a remote machine's shell."
That's true, but underneath, SSH's real job is simpler and more general: it
establishes **one encrypted, authenticated pipe between two machines**. The
remote shell you normally get is just *one thing* sent through that pipe.

Once that pipe exists, SSH can carry **any other TCP traffic** through it
too, not just keystrokes — this general capability is called **port
forwarding**, and it's the feature we actually used. We never opened a
remote shell at all (see the `-N` flag below).

## 4. The four forwarding modes, building up one at a time

### a) Local forwarding (`-L`)
"Open a port **on my machine**. Anything that connects to it gets tunneled
to the server, which then connects onward to some fixed destination I
specify." Used to reach something that's only visible from the server's
network (e.g. a database with no public IP) as if it were running on your
own laptop.

### b) Remote/basic reverse forwarding (`-R host:port`)
The mirror image: "Open a port **on the server**. Anything that connects to
it gets tunneled back to me, and I connect onward to some fixed destination
on my end." Classic use: exposing something running on your laptop (a local
dev server, say) to the public internet, using the remote server as the
public-facing entry point.

### c) Dynamic forwarding (`-D`)
Like local forwarding, but instead of one fixed destination baked in, the
forwarded port speaks a mini-protocol called **SOCKS**: whatever connects to
it can say, per-connection, *"proxy, please connect me to X:Y."* This is
what turns a forwarded port into a general-purpose proxy instead of a pipe
to one fixed place.

### d) Reverse *dynamic* forwarding (`-R 1080`, no destination given) — what we used
Combine (b) and (c): open a port **on the server** that speaks SOCKS. Now
**any process running on the server** can say *"connect me to arbitrary
destination X"* into that port, and the request tunnels back to your
laptop, which does the real outbound connection using its own internet
link. This mode is newer (OpenSSH 7.6+, 2017) and much less commonly taught
than the other three — which is exactly why it wasn't something you'd have
run into before.

## 5. What SOCKS actually is

SOCKS (we're using version 5) is a deliberately dumb protocol. It doesn't
know or care about HTTP, TLS, or anything application-specific — its entire
vocabulary is *"connect me to this IP/hostname and port, then just relay
raw bytes both directions."* Because it's this low-level, it works
transparently underneath **any** protocol built on TCP — including whatever
yt-dlp and Python's HTTPS libraries are doing. Neither yt-dlp nor YouTube
need to know a proxy is involved at all.

### `socks5://` vs `socks5h://` — why we specifically used the `h` variant
- `socks5://` — the **client** resolves the domain name (`youtube.com` →
  an IP) itself first, using its own DNS, then tells the proxy "connect to
  this IP." On our server, that DNS lookup happens *from the server*.
- `socks5h://` — DNS resolution is handed off to whatever is on the other
  end of the proxy too. The `h` means "let the proxy resolve the hostname."

We used `socks5h://127.0.0.1:1080` so that **both the DNS lookup and the
connection** happen from your laptop's network, not the server's — keeping
the server's fingerprint out of the picture entirely, not just the final
connection.

## 6. Our exact command, flag by flag

```
ssh -i ~/Downloads/paid-1_key.pem -R 1080 -N -f \
    -o ServerAliveInterval=30 -o ExitOnForwardFailure=yes \
    azureuser@20.235.214.26
```

| Flag | Meaning |
|---|---|
| `-i ~/Downloads/paid-1_key.pem` | Private key to authenticate as `azureuser` |
| `-R 1080` | Reverse **dynamic** forward (no `host:port` given → SOCKS mode) on remote port 1080 |
| `-N` | Don't run a remote shell/command — we only want the tunnel, nothing else |
| `-f` | Fork into the background once authenticated, so it doesn't tie up a terminal |
| `-o ServerAliveInterval=30` | Send a keepalive probe every 30s so idle-connection timeouts (common on NAT/firewalls) don't silently kill the tunnel |
| `-o ExitOnForwardFailure=yes` | If port 1080 can't be bound on the remote end, fail loudly immediately instead of starting a useless, silently-broken session |

## 7. Why this is safe by default: the loopback detail

A reverse-forwarded port, by default, only binds to the **server's own
loopback interface** (`127.0.0.1`) — meaning only processes running *on
that server* can connect to port 1080, not the entire internet. This
matters a lot: without this default, anyone on the internet could route
arbitrary traffic out through your home connection, turning your laptop
into an open, abusable proxy (spam, attacks, anything — all wearing your
home IP as the return address). Making it public would require the server
explicitly opting in via `GatewayPorts` in its SSH config — we did not do
that, and shouldn't.

## 8. Tracing one real request through the whole system, step by step

Scenario: you tick "Route through home IP" and click Check.

1. Your browser sends `POST /api/check {..., use_home_proxy: true}` to
   `http://20.235.214.26/`.
2. nginx (on the server) proxies it to the FastAPI backend at
   `127.0.0.1:8000`.
3. The backend sets `ydl_opts["proxy"] = "socks5h://127.0.0.1:1080"` and
   calls yt-dlp.
4. yt-dlp needs to fetch `https://www.youtube.com/...`. Because a SOCKS
   proxy is configured, instead of connecting directly to YouTube, it opens
   a TCP connection to **`127.0.0.1:1080` — still on the server** — and
   speaks the SOCKS5 handshake: *"please resolve and connect me to
   www.youtube.com:443."*
5. Port 1080 isn't a real proxy server — it's the server-side end of our
   SSH tunnel. `sshd` accepts this connection and relays the raw bytes back
   through the encrypted SSH channel to the `ssh` process sitting
   backgrounded on your laptop.
6. Your laptop's `ssh` client is the thing that actually implements the
   SOCKS request: it resolves `youtube.com` using your home network's DNS,
   and opens a real TCP+TLS connection to YouTube using your actual home
   ISP link.
7. **From YouTube's point of view, this is just a normal request from a
   residential IP** — no Azure/datacenter signal anywhere in it.
8. The response flows back the same path in reverse: YouTube → your laptop
   → through the SSH tunnel → port 1080 on the server → yt-dlp, which
   receives it exactly as if it had connected directly.
9. yt-dlp finishes extraction (or, for `/api/merge`, finishes *downloading*
   the video+audio bytes this same way); the ffmpeg merge step afterward is
   pure local computation on the server and needs no further network
   activity.

This is also why `/api/merge` is much slower through the tunnel than
`/api/check`: extraction only relays a small JSON response, but a merge
relays the **entire video's bytes** through your home connection twice
(down to your laptop, then back up to the server) before ffmpeg ever runs.

## 9. Where this same technique is used elsewhere

- **Home lab / NAS access**: a machine behind a home router with no public
  IP opens a reverse tunnel *outward* to a cheap VPS, so you can reach it
  from anywhere without any router port-forwarding config.
- **IoT/embedded remote support**: devices behind carrier-grade NAT
  "phone home" via a reverse tunnel so a technician can reach them later.
- **CI/CD runners** reaching back into a firewalled corporate network to
  touch an internal-only resource during a build.
- **Remote support tooling** in general — anything where the machine being
  helped can only make outbound connections, never receive inbound ones.
- Our exact use case — **borrowing a specific network identity for testing**
  — is a smaller, less-discussed application of the identical mechanism.

## 10. Operational caveats specific to our setup

- The tunnel is a **manual, foreground-backgrounded process on your
  laptop** — it is *not* managed by `pm2` or anything on the server. It
  dies if your laptop sleeps, loses network, or the `ssh` process gets
  killed. There's currently no automatic health check — if it's down and
  `use_home_proxy: true` is sent anyway, the request will just fail (SOCKS
  connection refused) rather than silently falling back.
- Check whether it's alive: `ps aux | grep "R 1080"` on your laptop, or
  just try `curl --socks5-hostname 127.0.0.1:1080 https://api.ipify.org`
  from the server — it should return your home IP.
- Kill it when done testing: find the PID from `ps aux | grep "R 1080"` and
  `kill` it, or just close the terminal if it wasn't `-f`'d.
- Treat it as a debugging aid for this project, not something to leave
  open indefinitely or rely on for the always-on public deployment.
