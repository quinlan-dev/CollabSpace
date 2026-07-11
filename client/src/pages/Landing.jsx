import { Link } from "react-router-dom";
import { getToken } from "../api.js";

const DEMO_LINES = [
  { text: "Q3 Launch Plan", cls: "demo-h" },
  { text: "Ship the onboarding revamp by the 18th.", cls: "" },
  { text: "Maya is drafting the announcement post", cls: "demo-live maya" },
  { text: "and Devon is wiring up the metrics dashboard.", cls: "demo-live devon" },
];

export default function Landing() {
  const loggedIn = !!getToken();
  return (
    <div className="landing">
      <div className="blob blob-a" aria-hidden="true" />
      <div className="blob blob-b" aria-hidden="true" />

      <nav className="nav">
        <div className="brand">
          <span className="brand-mark" />
          CollabSpace
        </div>
        <div className="nav-actions">
          <a href="#features">Features</a>
          <a href="https://github.com/quinlan-dev/CollabSpace" target="_blank" rel="noopener noreferrer">GitHub</a>
          {loggedIn ? (
            <Link className="btn btn-primary" to="/app">Open workspace</Link>
          ) : (
            <>
              <Link to="/login">Sign in</Link>
              <Link className="btn btn-primary" to="/register">Get started free</Link>
            </>
          )}
        </div>
      </nav>

      <header className="hero">
        <p className="hero-tag">
          <span className="live-dot" /> Real-time sync, live right now
        </p>
        <h1>
          Write together,<br />
          <span className="grad">without waiting your turn.</span>
        </h1>
        <p className="hero-sub">
          CollabSpace keeps every keystroke in sync across your whole team.
          Live cursors, instant conflict resolution, and shared documents
          that just work, even when everyone types at once.
        </p>
        <div className="hero-cta">
          <Link className="btn btn-primary btn-lg" to={loggedIn ? "/app" : "/register"}>
            Start writing free
          </Link>
          <a className="btn btn-ghost btn-lg" href="#features">See how it works</a>
        </div>

        <div className="demo-card" aria-hidden="true">
          <div className="demo-bar">
            <span className="dot red" /><span className="dot yellow" /><span className="dot green" />
            <span className="demo-title">launch-plan.doc</span>
            <span className="demo-avatars">
              <span className="avatar maya">M</span>
              <span className="avatar devon">D</span>
              <span className="avatar you">Y</span>
            </span>
          </div>
          <div className="demo-body">
            {DEMO_LINES.map((line, i) => (
              <p key={i} className={line.cls}>
                {line.text}
                {line.cls.includes("maya") && <span className="fake-caret maya-caret"><i>Maya</i></span>}
                {line.cls.includes("devon") && <span className="fake-caret devon-caret"><i>Devon</i></span>}
              </p>
            ))}
          </div>
        </div>
      </header>

      <section id="features" className="features">
        <h2>Everything a shared doc should do</h2>
        <div className="feature-grid">
          <div className="feature">
            <div className="feature-icon">&#9889;</div>
            <h3>Conflict-free editing</h3>
            <p>Operational transformation resolves simultaneous edits on the server, so two people typing in the same sentence never clobber each other.</p>
          </div>
          <div className="feature">
            <div className="feature-icon">&#128064;</div>
            <h3>Live cursors and presence</h3>
            <p>See exactly where your teammates are working, with named color-coded cursors and a live roster of who is in the document.</p>
          </div>
          <div className="feature">
            <div className="feature-icon">&#128274;</div>
            <h3>Roles that mean something</h3>
            <p>Share as editor or viewer. JWT-backed auth and per-document access control keep drafts private until you say otherwise.</p>
          </div>
          <div className="feature">
            <div className="feature-icon">&#128190;</div>
            <h3>Saved as you type</h3>
            <p>Documents persist to MongoDB automatically, and Redis pub/sub keeps every server instance broadcasting the same edits.</p>
          </div>
          <div className="feature">
            <div className="feature-icon">&#128260;</div>
            <h3>Drops nothing on bad wifi</h3>
            <p>Edits queue locally and replay when the connection returns, transformed against everything you missed while offline.</p>
          </div>
          <div className="feature">
            <div className="feature-icon">&#128640;</div>
            <h3>Fast by default</h3>
            <p>A single splice per keystroke over one WebSocket. No polling, no full-document diffs, no spinner while you wait.</p>
          </div>
        </div>
      </section>

      <section className="cta-band">
        <h2>Your next doc is a shared doc.</h2>
        <p>Create an account and invite someone in under a minute.</p>
        <Link className="btn btn-primary btn-lg" to="/register">Get started free</Link>
      </section>

      <footer className="footer">
        Built by <a href="https://github.com/quinlan-dev" target="_blank" rel="noopener noreferrer">Quinlan Hoang</a>.
        Node.js, React, WebSockets, MongoDB, Redis.
      </footer>
    </div>
  );
}
