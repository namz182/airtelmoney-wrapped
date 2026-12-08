import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { extractRows, sampleLines, totals } from "./core.mjs";
import { makeScenes, drawScene, sceneText } from "./scenes.mjs";
import "./style.css";

function trackUmami(eventName) {
  try {
    if (typeof window.umami?.track === "function") window.umami.track(eventName);
  } catch {
    // Analytics must never interrupt statement processing or playback.
  }
}
function routeFromPath(pathname) {
  const path = pathname.replace(/\/+$/, "") || "/";
  return path === "/guide" || path === "/privacy" ? path : "/";
}
function followInternalLink(event, navigate) {
  if (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
    return;
  event.preventDefault();
  navigate();
}

function Mosaic() {
  return (
    <div className="pix" aria-hidden="true">
      {[
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 2],
        [2, 2],
        [2, 1],
        [3, 0],
        [6, 0],
        [7, 0],
        [7, 1],
        [5, 2],
        [5, 3],
        [6, 3],
        [6, 4],
        [7, 4],
        [0, 4],
        [1, 4],
        [1, 5],
        [2, 5],
        [4, 4],
        [4, 5],
        [5, 5],
        [7, 5],
      ].map(([x, y], i) => (
        <span
          key={i}
          style={{ gridColumn: x + 1, gridRow: y + 1 }}
          className={i > 15 ? "violet" : i % 4 === 2 ? "symbols" : "acid"}
        >
          {i % 4 === 2 ? "✳ ⊙ × ⊡" : null}
        </span>
      ))}
    </div>
  );
}
function renderVideo(scenes, onProgress, signal) {
  return new Promise((resolve, reject) => {
    const c = document.createElement("canvas");
    const scale = window.matchMedia("(max-width: 700px)").matches ? 0.75 : 1;
    c.width = 720 * scale;
    c.height = 1280 * scale;
    if (!c.captureStream || typeof MediaRecorder === "undefined") {
      reject(
        new Error(
          "Video export is unavailable in this browser. Try a recent desktop Chrome or Edge.",
        ),
      );
      return;
    }
    const types = ["video/mp4;codecs=avc1.42001E", "video/mp4"];
    const type = types.find((x) => MediaRecorder.isTypeSupported(x));
    if (!type) {
      reject(
        new Error(
          "MP4 video export is not supported in this browser. Try Safari or a recent Chrome or Edge.",
        ),
      );
      return;
    }
    let rec, stream;
    try {
      stream = c.captureStream(30);
      rec = new MediaRecorder(stream, {
        mimeType: type,
        videoBitsPerSecond: scale === 1 ? 3000000 : 1800000,
      });
    } catch {
      stream?.getTracks().forEach((v) => v.stop());
      reject(new Error("Video encoding could not start in this browser."));
      return;
    }
    const ctx = c.getContext("2d"),
      chunks = [];
    ctx.scale(scale, scale);
    let started = 0,
      frame = 0,
      finished = false,
      aborted = false;
    const stop = () => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(frame);
      if (rec.state !== "inactive") rec.stop();
    };
    const onAbort = () => {
      aborted = true;
      stop();
    };
    const cleanup = () => {
      signal.removeEventListener("abort", onAbort);
      stream.getTracks().forEach((v) => v.stop());
    };
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    rec.onerror = () => {
      cancelAnimationFrame(frame);
      cleanup();
      reject(new Error("Recording failed. Try another browser."));
    };
    rec.onstop = () => {
      cleanup();
      if (aborted) {
        reject(new DOMException("Export cancelled", "AbortError"));
        return;
      }
      const mime = rec.mimeType || type;
      if (!mime.includes("mp4")) {
        reject(new Error("This browser did not produce an MP4 video."));
        return;
      }
      if (!chunks.length) {
        reject(
          new Error(
            "No video was captured. Keep this tab open while exporting.",
          ),
        );
        return;
      }
      resolve({
        blob: new Blob(chunks, { type: mime }),
        extension: "mp4",
      });
    };
    const duration = scenes.reduce((a, b) => a + b.ms, 0);
    let sceneIndex = 0,
      sceneStarted = 0,
      completedMs = 0,
      lastSceneFrames = 0;
    function draw(now) {
      if (!started) started = now;
      if (!sceneStarted) sceneStarted = now;
      const scene = scenes[sceneIndex];
      const sceneElapsed = Math.max(0, now - sceneStarted);
      const sceneComplete = sceneElapsed >= scene.ms;
      drawScene(ctx, scene, sceneIndex, sceneComplete ? scene.ms : sceneElapsed);
      lastSceneFrames = sceneComplete ? lastSceneFrames + 1 : 0;
      const elapsed = Math.min(
        duration,
        completedMs + Math.min(sceneElapsed, scene.ms),
      );
      onProgress(Math.floor((elapsed / duration) * 100));

      // Advance at most one scene per frame and leave each scene on the canvas
      // for two frames. A delayed animation frame can therefore never jump
      // over the remaining scenes in the export.
      if (sceneComplete && lastSceneFrames >= 2) {
        completedMs += scene.ms;
        if (sceneIndex === scenes.length - 1) {
          stop();
          return;
        }
        sceneIndex++;
        sceneStarted = now;
        lastSceneFrames = 0;
      }
      frame = requestAnimationFrame(draw);
    }
    rec.start(250);
    signal.addEventListener("abort", onAbort, { once: true });
    frame = requestAnimationFrame(draw);
  });
}
function SceneCanvas({ scene, index, playing }) {
  const canvas = useRef(null);
  useEffect(() => {
    const node = canvas.current,
      ctx = node.getContext("2d");
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const scale = window.matchMedia("(max-width: 700px)").matches ? 0.75 : 1;
    node.width = 720 * scale;
    node.height = 1280 * scale;
    ctx.scale(scale, scale);
    if (!playing || reduced) {
      drawScene(ctx, scene, index, scene.ms, true, false);
      return;
    }
    let handle, start;
    function run(now) {
      start ??= now;
      const elapsed = now - start;
      drawScene(ctx, scene, index, elapsed, false, false);
      if (elapsed < scene.ms) handle = requestAnimationFrame(run);
    }
    handle = requestAnimationFrame(run);
    return () => cancelAnimationFrame(handle);
  }, [scene, index, playing]);
  return (
    <>
      <canvas ref={canvas} className="motionScene" aria-hidden="true" />
      <div className="srOnly" aria-live="polite">
        <h2>{scene.title}</h2>
        {sceneText(scene).map((v, i) => (
          <p key={i}>{v}</p>
        ))}
      </div>
    </>
  );
}
let githubStarsRequest;
function fetchGithubStars() {
  githubStarsRequest ??= fetch(
    "https://api.github.com/repos/namz182/airtelmoney-wrapped",
    { headers: { Accept: "application/vnd.github+json" }, credentials: "omit" },
  )
    .then((response) => {
      if (!response.ok) throw new Error("GitHub star count unavailable");
      return response.json();
    })
    .then((data) =>
      Number.isFinite(data.stargazers_count) ? data.stargazers_count : null,
    )
    .catch(() => null);
  return githubStarsRequest;
}
function GithubButton() {
  const [stars, setStars] = useState(null);
  useEffect(() => {
    let active = true;
    fetchGithubStars().then((count) => {
      if (active) setStars(count);
    });
    return () => {
      active = false;
    };
  }, []);
  return (
    <a
      className="githubButton"
      href="https://github.com/namz182/airtelmoney-wrapped"
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => trackUmami("github_clicked")}
      aria-label={
        stars === null
          ? "Open Money Wrapped on GitHub"
          : `Open Money Wrapped on GitHub, ${stars} stars`
      }
    >
      <span>GitHub</span>
      <span className="githubStars">
        <span aria-hidden="true">★</span> {stars ?? "…"}
      </span>
    </a>
  );
}
function SiteHeader() {
  return (
    <header className="top">
      <a className="brand" href="./">
        <span className="mark">
          <img src="/favicon.png" width="37" height="37" alt="" />
        </span>
        Money<span>Wrapped</span>
      </a>
      <div className="headerActions">
        <GithubButton />
      </div>
    </header>
  );
}
function SiteFooter({ onPrivacy, privacyActive = false }) {
  return (
    <footer className="siteFooter">
      <div className="footerCopy">
        <p className="footerLead">Your statement stays in this browser.</p>
        <p>
          Money Wrapped is an independent project and is not affiliated with or
          endorsed by Airtel Money.
        </p>
      </div>
      <nav className="footerLinks" aria-label="Footer">
        {privacyActive ? (
          <span aria-current="page">Privacy policy</span>
        ) : (
          <a
            href="/privacy"
            onClick={(event) => {
              if (onPrivacy) followInternalLink(event, onPrivacy);
            }}
          >
            Privacy policy
          </a>
        )}
        <a href="https://mainza.dev">Made by mainza.dev</a>
      </nav>
    </footer>
  );
}
function StatementGuide({ onUpload, onPrivacy }) {
  return (
    <div className="shell guideShell">
      <SiteHeader />
      <main className="guidePage">
        <section className="guideIntro">
          <h1>Get your Airtel Money statement.</h1>
          <p>
            Use the Airtel app to download a PDF, then bring it here to make
            your recap.
          </p>
        </section>
        <div className="guideSteps">
          <article className="guideStep">
            <div className="guideCopy">
              <span className="guideNumber">1</span>
              <div>
                <h2>Open More and Airtel Money Services</h2>
                <p>
                  In the Airtel app, tap <strong>More</strong> in the bottom
                  menu. Expand <strong>Airtel Money Services</strong>.
                </p>
              </div>
            </div>
            <img
              src="/guide/1-and-2.jpeg"
              alt="Airtel app menu showing More and Airtel Money Services"
              loading="lazy"
            />
          </article>
          <article className="guideStep">
            <div className="guideCopy">
              <span className="guideNumber">2</span>
              <div>
                <h2>Go to Transaction History</h2>
                <p>
                  Tap <strong>Transaction History</strong> in the Airtel Money
                  Services list.
                </p>
              </div>
            </div>
            <img
              src="/guide/3.jpeg"
              alt="Airtel Money Services menu with Transaction History highlighted"
              loading="lazy"
            />
          </article>
          <article className="guideStep">
            <div className="guideCopy">
              <span className="guideNumber">3</span>
              <div>
                <h2>Choose Download Statement</h2>
                <p>
                  On the transaction history screen, tap{" "}
                  <strong>Download Statement</strong> near the bottom.
                </p>
              </div>
            </div>
            <img
              src="/guide/4.jpeg"
              alt="Transaction History screen with Download Statement button"
              loading="lazy"
            />
          </article>
          <article className="guideStep">
            <div className="guideCopy">
              <span className="guideNumber">4</span>
              <div>
                <h2>Select a period and download the PDF</h2>
                <p>
                  Choose a statement period, then tap{" "}
                  <strong>Download PDF</strong>. Some longer periods are
                  available by email only.
                </p>
              </div>
            </div>
            <img
              src="/guide/5.jpeg"
              alt="Statement period options with Download PDF and email buttons"
              loading="lazy"
            />
          </article>
        </div>
        <section className="guideFinish">
          <div>
            <h2>Statement ready?</h2>
            <p>Upload the PDF to create your private money recap.</p>
          </div>
          <button className="primary" onClick={onUpload}>
            Choose your statement PDF
          </button>
        </section>
      </main>
      <SiteFooter onPrivacy={onPrivacy} />
    </div>
  );
}
function PrivacyPolicy() {
  return (
    <div className="shell guideShell privacyShell">
      <SiteHeader />
      <main className="guidePage privacyPage">
        <section className="guideIntro">
          <p className="guideKicker">Privacy policy</p>
          <h1>Your statement stays in this browser.</h1>
          <p>
            Money Wrapped makes a personal recap from an Airtel Money
            statement. Your statement is processed on your device, not uploaded
            to us.
          </p>
        </section>
        <div className="privacySections">
          <section>
            <h2>Statement processing</h2>
            <p>
              When you choose a PDF, your browser reads it and extracts the
              transaction details needed for the recap. The file and parsed
              details stay in browser memory. Money Wrapped has no account
              system, statement database, or upload endpoint.
            </p>
          </section>
          <section>
            <h2>Recaps and videos</h2>
            <p>
              Recaps and videos are created in your browser. They may show the
              account holder, dates, amounts, recipients, and withdrawal agents
              from your statement. Turn on <strong>Hide names</strong> before
              creating a video to hide the account holder, recipients, and
              agents. Amounts and dates remain visible.
            </p>
          </section>
          <section>
            <h2>Sharing and downloads</h2>
            <p>
              Your statement and recap are never shared automatically. If you
              choose Share or Download, your browser or device handles the file
              and any destination you select. Copies saved or shared from your
              device are governed by that device or service.
            </p>
          </section>
          <section>
            <h2>Network requests</h2>
            <p>
              The app loads its files from this website. It also asks GitHub for
              the public repository’s star count for the header button. That
              request does not include your statement, but GitHub may receive
              ordinary connection information such as your IP address. Opening
              GitHub follows GitHub’s own privacy practices.
            </p>
          </section>
          <section>
            <h2>Analytics</h2>
            <p>
              We use Umami Cloud to measure page views and feature use. The app
              records event names for PDF selection, processing success or
              failure, recap generation, playback start or completion, opening
              Share, video downloads or sharing, and GitHub clicks. These events
              do not include the PDF, its file name, transaction details, names,
              or amounts. Umami may collect page and referrer URLs, browser and
              device information, and approximate location. Its tracker does
              not use cookies. See the{" "}
              <a href="https://docs.umami.is/docs/faq">Umami FAQ</a> for details.
            </p>
          </section>
          <section>
            <h2>Storage and your choices</h2>
            <p>
              Money Wrapped does not use advertising cookies and does not save
              statements in browser storage. Closing or reloading the tab clears
              the recap held in memory. You can try the sample recap without
              selecting a statement.
            </p>
          </section>
          <section>
            <h2>Questions</h2>
            <p>
              For privacy questions, visit <a href="https://mainza.dev">mainza.dev</a>.
              Money Wrapped is independent and is not affiliated with or
              endorsed by Airtel Money.
            </p>
          </section>
        </div>
        <p className="policyUpdated">Last updated December 8, 2026</p>
      </main>
      <SiteFooter privacyActive />
    </div>
  );
}
function App() {
  const [result, setResult] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [drag, setDrag] = useState(false),
    [hideNames, setHideNames] = useState(false),
    [index, setIndex] = useState(0),
    [playing, setPlaying] = useState(false),
    [modal, setModal] = useState(false),
    [progress, setProgress] = useState(null),
    [video, setVideo] = useState(null),
    [route, setRoute] = useState(() => routeFromPath(window.location.pathname));
  const input = useRef(null),
    controller = useRef(null),
    touch = useRef(null),
    storyEl = useRef(null),
    wheelAt = useRef(0),
    storyIndex = useRef(0),
    dialog = useRef(null),
    shareButton = useRef(null),
    resume = useRef(false),
    swiped = useRef(0);
  const t = React.useMemo(
    () => (result ? totals(result.rows, result.summary) : null),
    [result],
  );
  const scenes = React.useMemo(
    () => (t ? makeScenes(result, t) : []),
    [result, t],
  );
  const scene = scenes[index],
    last = scenes.length - 1;
  function navigate(path, replace = false) {
    const method = replace ? "replaceState" : "pushState";
    window.history[method]({ moneyWrappedRoute: path }, "", path);
    setRoute(path);
  }
  useEffect(() => {
    trackUmami("page_view");
  }, []);
  useEffect(() => {
    document.title =
      route === "/guide"
        ? "Download an Airtel Money statement · Money Wrapped"
        : route === "/privacy"
          ? "Privacy policy · Money Wrapped"
          : "Money Wrapped";
  }, [route]);
  useEffect(() => {
    const onPopState = () => {
      const path = routeFromPath(window.location.pathname);
      setRoute(path);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  useEffect(() => {
    if (!playing || !scene) return;
    const timer = setTimeout(() => {
        if (index === last) {
          setPlaying(false);
          trackUmami("replay_completed");
        }
      else setIndex((i) => i + 1);
    }, scene.ms);
    return () => clearTimeout(timer);
  }, [playing, index, last, scene]);
  storyIndex.current = index;
  useEffect(() => {
    const el = storyEl.current;
    if (!el) return;
    const scroll = (e) => {
      if (Math.abs(e.deltaY) < 12 || Math.abs(e.deltaX) > Math.abs(e.deltaY))
        return;
      e.preventDefault();
      const sign = Math.sign(e.deltaY),
        current = storyIndex.current;
      if ((current === 0 && sign < 0) || (current === last && sign > 0)) return;
      const now = Date.now();
      if (now - wheelAt.current < 480) return;
      wheelAt.current = now;
      setIndex((i) => Math.min(last, Math.max(0, i + sign)));
    };
    el.addEventListener("wheel", scroll, { passive: false });
    return () => el.removeEventListener("wheel", scroll);
  }, [result, last]);
  useEffect(
    () => () => {
      if (video) URL.revokeObjectURL(video.url);
    },
    [video],
  );
  useEffect(() => {
    if (!result) return;
    document.body.classList.add("replayOpen");
    const pop = () => reset();
    window.addEventListener("popstate", pop);
    return () => {
      document.body.classList.remove("replayOpen");
      window.removeEventListener("popstate", pop);
    };
  }, [result]);
  useEffect(() => {
    if (modal && !dialog.current?.open) dialog.current?.showModal();
  }, [modal]);
  function clearExport() {
    controller.current?.abort();
    controller.current = null;
    setVideo(null);
    setProgress(null);
  }
  function reset() {
    clearExport();
    setResult(null);
    setError("");
    setModal(false);
    setPlaying(false);
  }
  function present(r) {
    clearExport();
    setError("");
    setIndex(0);
    setHideNames(false);
    setModal(false);
    setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    trackUmami("wrapped_generated");
    trackUmami("replay_started");
    if (!history.state?.moneyWrappedReplay)
      history.pushState({ moneyWrappedReplay: true }, "");
    setResult(r);
    requestAnimationFrame(() =>
      storyEl.current?.focus({ preventScroll: true }),
    );
  }
  async function upload(file) {
    if (!file || busy) return;
    trackUmami("statement_selected");
    setError("");
    setBusy(true);
    try {
      const { parsePdf } = await import("./pdf.mjs");
      const parsed = await parsePdf(file);
      trackUmami("statement_processed");
      present(parsed);
    } catch (e) {
      trackUmami("statement_failed");
      setError(
        e?.message && e.message.length < 160
          ? e.message
          : "The PDF couldn’t be read. Check the format or use the sample.",
      );
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }
  function openShare() {
    setError("");
    trackUmami("share_opened");
    resume.current = playing;
    setPlaying(false);
    setModal(true);
  }
  function closeShare() {
    if (controller.current) clearExport();
    setModal(false);
    setError("");
    setPlaying(resume.current);
    requestAnimationFrame(() => shareButton.current?.focus());
  }
  async function exportVideo() {
    if (!t || progress !== null) return;
    clearExport();
    setError("");
    const runner = new AbortController();
    controller.current = runner;
    setProgress(0);
    try {
      const output = makeScenes(result, t, {
        account: !hideNames,
        recipients: !hideNames,
      });
      const { blob, extension } = await renderVideo(
        output,
        setProgress,
        runner.signal,
      );
      if (!runner.signal.aborted) {
        const file = new File([blob], "money-wrapped." + extension, {
          type: blob.type,
        });
        setVideo({ url: URL.createObjectURL(file), extension, file });
      }
    } catch (e) {
      if (e.name !== "AbortError") setError(e.message);
    } finally {
      if (controller.current === runner) {
        controller.current = null;
        setProgress(null);
      }
    }
  }
  const shareable =
    video &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [video.file] });
  async function nativeShare() {
    if (!shareable) return;
    try {
      await navigator.share({ files: [video.file] });
      trackUmami("video_shared");
    } catch (e) {
      if (e.name !== "AbortError")
        setError("Sharing isn’t available here. Download the video instead.");
    }
  }
  function slide(dir) {
    setIndex((i) => Math.min(last, Math.max(0, i + dir)));
  }
  function toggle() {
    if (Date.now() - swiped.current < 320) return;
    if (!playing && index === last) setIndex(0);
    setPlaying((x) => !x);
  }
  function gestureStart(e) {
    if (e.touches.length !== 1) {
      touch.current = null;
      return;
    }
    const t = e.touches[0];
    touch.current = { x: t.clientX, y: t.clientY };
  }
  function gestureEnd(e) {
    const start = touch.current;
    touch.current = null;
    if (!start || !e.changedTouches[0]) return;
    const t = e.changedTouches[0],
      dy = start.y - t.clientY,
      dx = start.x - t.clientX;
    if (Math.abs(dy) > 45 && Math.abs(dy) > Math.abs(dx) * 1.25) {
      swiped.current = Date.now();
      slide(Math.sign(dy));
    }
  }
  function storyKey(e) {
    if (e.target !== e.currentTarget) return;
    if (["ArrowDown", "ArrowRight", "PageDown"].includes(e.key)) {
      e.preventDefault();
      slide(1);
    } else if (["ArrowUp", "ArrowLeft", "PageUp"].includes(e.key)) {
      e.preventDefault();
      slide(-1);
    } else if (e.key === " ") {
      e.preventDefault();
      toggle();
    } else if (e.key === "Escape")
      history.state?.moneyWrappedReplay ? history.back() : reset();
  }
  if (route === "/privacy" && !result)
    return <PrivacyPolicy />;
  if (route === "/guide" && !result)
    return (
      <StatementGuide
        onUpload={() => {
          navigate("/", true);
          requestAnimationFrame(() => input.current?.click());
        }}
        onPrivacy={() => navigate("/privacy")}
      />
    );
  if (result && scene)
    return (
      <main
        className="fullReplay"
        style={{ "--replayBackdrop": scene.color, "--replayInk": scene.ink }}
        aria-label="Money Wrapped replay"
      >
        <div
          className="fullScene"
          ref={storyEl}
          tabIndex={0}
          role="region"
          aria-label="Replay. Swipe up for the next scene. Tap or press Space to pause or play."
          onTouchStart={gestureStart}
          onTouchEnd={gestureEnd}
          onTouchCancel={() => {
            touch.current = null;
          }}
          onKeyDown={storyKey}
          onClick={toggle}
        >
          <SceneCanvas scene={scene} index={index} playing={playing} />
        </div>
        <a
          className="sceneSiteLink"
          href="https://moneywrapped.mainza.dev"
          target="_blank"
          rel="noopener noreferrer"
        >
          moneywrapped.mainza.dev
        </a>
        <div className="shareDock">
          <button ref={shareButton} className="shareButton" onClick={openShare}>
            Share
          </button>
        </div>
        {modal && (
          <dialog
            ref={dialog}
            className="shareDialog"
            aria-labelledby="shareTitle"
            onClose={closeShare}
            onClick={(e) => {
              if (e.target === e.currentTarget) dialog.current?.close();
            }}
          >
            <div className="shareSheet">
              <div className="shareHead">
                <h2 id="shareTitle">Share video</h2>
                <button
                  className="shareClose"
                  aria-label="Close share panel"
                  onClick={() => dialog.current?.close()}
                >
                  ×
                </button>
              </div>
              <label className="shareSwitch">
                <span>Hide names</span>
                <input
                  role="switch"
                  type="checkbox"
                  checked={hideNames}
                  disabled={progress !== null}
                  onChange={(e) => {
                    clearExport();
                    setHideNames(e.target.checked);
                  }}
                />
              </label>
              {result.skipped > 0 && (
                <p className="notice" role="status">
                  {result.skipped} transaction row
                  {result.skipped === 1 ? " was" : "s were"} skipped. Check
                  totals against your statement.
                </p>
              )}
              {!video && (
                <button
                  className="primary wide"
                  disabled={progress !== null}
                  onClick={exportVideo}
                >
                  {progress !== null
                    ? "Preparing video… " + progress + "%"
                    : "Create video"}
                </button>
              )}
              {progress !== null && (
                <button
                  className="textButton exportCancel"
                  onClick={() => controller.current?.abort()}
                >
                  Cancel export
                </button>
              )}
              {shareable && (
                <button className="primary wide" onClick={nativeShare}>
                  Share video
                </button>
              )}
              {video && (
                <a
                  className={
                    "download " + (shareable ? "downloadSecondary" : "")
                  }
                  href={video.url}
                  download={video.file.name}
                  onClick={() => trackUmami("video_downloaded")}
                >
                  Download MP4
                </a>
              )}
              {error && (
                <p className="notice" role="alert">
                  {error}
                </p>
              )}
            </div>
          </dialog>
        )}
      </main>
    );
  return (
    <div className="shell">
      <SiteHeader />
      <main>
        <section
          className={"hero minimal " + (drag ? "drag" : "")}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            upload(e.dataTransfer.files[0]);
          }}
        >
          <div className="pitch">
            <h1>
              Your money.
              <br />
              <em>In motion.</em>
            </h1>
            <p>Turn an Airtel Money PDF into your recap.</p>
            <input
              ref={input}
              type="file"
              accept=".pdf,application/pdf"
              onChange={(e) => upload(e.target.files[0])}
              hidden
            />
            <div className="landingActions">
              <button
                className="primary uploadCta"
                disabled={busy}
                onClick={() => input.current.click()}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 16V4m0 0L7 9m5-5 5 5M5 14v5h14v-5" />
                </svg>
                {busy
                  ? "Reading your statement…"
                  : "Upload Airtel Money Statement"}
              </button>
              <a
                className="textButton guideLink"
                href="/guide"
                onClick={(event) =>
                  followInternalLink(event, () => navigate("/guide"))
                }
              >
                How to download a statement?
              </a>
              <button
                className="textButton"
                disabled={busy}
                onClick={() => present(extractRows(sampleLines))}
              >
                Try a sample
              </button>
            </div>
            {error && (
              <p className="notice" role="alert">
                {error}
              </p>
            )}
          </div>
          <div className="art" aria-hidden="true">
            <div className="artgrid" />
            <Mosaic />
          </div>
        </section>
      </main>
      <SiteFooter onPrivacy={() => navigate("/privacy")} />
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
