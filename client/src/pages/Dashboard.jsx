import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, getUser, clearSession } from "../api.js";

function timeAgo(date) {
  const s = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export default function Dashboard() {
  const navigate = useNavigate();
  const user = getUser();
  const [docs, setDocs] = useState(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);

  async function load() {
    try {
      const res = await api("/docs");
      setDocs(res.docs);
    } catch (err) {
      if (err.status === 401) {
        clearSession();
        navigate("/login");
      } else {
        setError(err.message);
      }
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function createDoc() {
    setCreating(true);
    try {
      const res = await api("/docs", { method: "POST", body: JSON.stringify({ title: "Untitled" }) });
      navigate(`/doc/${res.doc.id}`);
    } catch (err) {
      setError(err.message);
      setCreating(false);
    }
  }

  async function removeDoc(e, doc) {
    e.preventDefault();
    e.stopPropagation();
    if (!confirm(`Delete "${doc.title}"? This cannot be undone.`)) return;
    await api(`/docs/${doc.id}`, { method: "DELETE" });
    load();
  }

  function logout() {
    clearSession();
    navigate("/");
  }

  return (
    <div className="dash">
      <nav className="nav nav-app">
        <Link to="/" className="brand"><span className="brand-mark" /> CollabSpace</Link>
        <div className="nav-actions">
          <span className="whoami">{user?.name}</span>
          <button className="btn btn-ghost btn-sm" onClick={logout}>Sign out</button>
        </div>
      </nav>

      <main className="dash-main">
        <div className="dash-head">
          <h1>Your documents</h1>
          <button className="btn btn-primary" onClick={createDoc} disabled={creating}>
            {creating ? "Creating..." : "+ New document"}
          </button>
        </div>

        {error && <p className="form-error">{error}</p>}

        {docs === null ? (
          <p className="muted">Loading...</p>
        ) : docs.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">&#128221;</div>
            <h2>Nothing here yet</h2>
            <p>Create your first document and share it with someone. Edits show up on their screen as you type.</p>
            <button className="btn btn-primary" onClick={createDoc}>Create a document</button>
          </div>
        ) : (
          <div className="doc-grid">
            {docs.map((doc) => (
              <Link key={doc.id} to={`/doc/${doc.id}`} className="doc-card">
                <div className="doc-card-head">
                  <h3>{doc.title}</h3>
                  <span className={`role-badge role-${doc.role}`}>{doc.role}</span>
                </div>
                <p className="doc-preview">{doc.preview || "Empty document"}</p>
                <div className="doc-meta">
                  <span>Edited {timeAgo(doc.updatedAt)}</span>
                  {doc.members.length > 0 && <span>{doc.members.length + 1} people</span>}
                  {doc.role === "owner" && (
                    <button className="doc-delete" title="Delete" onClick={(e) => removeDoc(e, doc)}>
                      Delete
                    </button>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
