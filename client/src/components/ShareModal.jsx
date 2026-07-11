import { useState } from "react";
import { api } from "../api.js";

export default function ShareModal({ doc, onClose, onChanged }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("editor");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function addMember(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await api(`/docs/${doc.id}/share`, {
        method: "POST",
        body: JSON.stringify({ email, role }),
      });
      onChanged(res.doc);
      setEmail("");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeMember(memberEmail) {
    const res = await api(`/docs/${doc.id}/share/${encodeURIComponent(memberEmail)}`, {
      method: "DELETE",
    });
    onChanged(res.doc);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>Share "{doc.title}"</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        <p className="muted">
          People you add sign in with their own account and the document
          appears in their workspace.
        </p>

        <form className="share-form" onSubmit={addMember}>
          <input
            type="email"
            placeholder="teammate@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="editor">Editor</option>
            <option value="viewer">Viewer</option>
          </select>
          <button className="btn btn-primary" disabled={busy}>Add</button>
        </form>
        {error && <p className="form-error">{error}</p>}

        <ul className="member-list">
          <li>
            <span>{doc.ownerEmail}</span>
            <span className="role-badge role-owner">owner</span>
          </li>
          {doc.members.map((m) => (
            <li key={m.email}>
              <span>{m.email}</span>
              <span className={`role-badge role-${m.role}`}>{m.role}</span>
              <button className="member-remove" onClick={() => removeMember(m.email)}>Remove</button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
