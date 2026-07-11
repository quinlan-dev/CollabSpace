import { useEffect, useRef, useState, useCallback } from "react";
import { Link, useParams } from "react-router-dom";
import { api, getToken, getUser } from "../api.js";
import { CollabClient } from "../collabClient.js";
import { apply, diffOp, transformCursor } from "../ot.js";
import RemoteCursors from "../components/RemoteCursors.jsx";
import ShareModal from "../components/ShareModal.jsx";

export default function Editor() {
  const { id } = useParams();
  const user = getUser();

  const taRef = useRef(null);
  const clientRef = useRef(null);
  const shadowRef = useRef("");
  const cursorTimer = useRef(null);

  const [doc, setDoc] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [status, setStatus] = useState("connecting");
  const [pending, setPending] = useState(0);
  const [peers, setPeers] = useState([]);
  const [cursors, setCursors] = useState({});
  const [text, setText] = useState("");
  const [scrollTick, setScrollTick] = useState(0);
  const [showShare, setShowShare] = useState(false);
  const [clientId, setClientId] = useState(null);

  const canEdit = doc && ["owner", "editor"].includes(doc.role);

  /* load metadata */
  useEffect(() => {
    api(`/docs/${id}`)
      .then((res) => setDoc(res.doc))
      .catch(() => setNotFound(true));
  }, [id]);

  /* collab connection */
  useEffect(() => {
    const client = new CollabClient({
      docId: id,
      token: getToken(),
      onInit: (msg) => {
        shadowRef.current = msg.text;
        setText(msg.text);
        setClientId(msg.clientId);
        setPeers(msg.peers);
        setCursors({});
        if (taRef.current) taRef.current.value = msg.text;
      },
      onRemoteOp: (op) => {
        const ta = taRef.current;
        if (!ta) return;
        const selStart = transformCursor(ta.selectionStart, op);
        const selEnd = transformCursor(ta.selectionEnd, op);
        const next = apply(shadowRef.current, op);
        shadowRef.current = next;
        ta.value = next;
        ta.setSelectionRange(selStart, selEnd);
        setText(next);
        setCursors((prev) => {
          const moved = {};
          for (const [cid, c] of Object.entries(prev)) {
            moved[cid] = { ...c, pos: transformCursor(c.pos, op) };
          }
          return moved;
        });
      },
      onResync: (msg) => {
        shadowRef.current = msg.text;
        setText(msg.text);
        if (taRef.current) taRef.current.value = msg.text;
      },
      onPeers: (list) => {
        setPeers(list);
        setCursors((prev) => {
          const alive = new Set(list.map((p) => p.clientId));
          return Object.fromEntries(Object.entries(prev).filter(([cid]) => alive.has(cid)));
        });
      },
      onCursor: (msg) => {
        setCursors((prev) => ({
          ...prev,
          [msg.clientId]: { clientId: msg.clientId, pos: msg.pos, name: msg.name, color: msg.color },
        }));
      },
      onStatus: (s) => setStatus(s),
      onPending: (n) => setPending(n),
    });
    clientRef.current = client;
    return () => client.close();
  }, [id]);

  const shareCursor = useCallback(() => {
    clearTimeout(cursorTimer.current);
    cursorTimer.current = setTimeout(() => {
      const ta = taRef.current;
      if (ta && clientRef.current) {
        clientRef.current.sendCursor(ta.selectionStart, ta.selectionEnd);
      }
    }, 120);
  }, []);

  function onInput() {
    const ta = taRef.current;
    const op = diffOp(shadowRef.current, ta.value);
    if (!op) return;
    shadowRef.current = ta.value;
    setText(ta.value);
    clientRef.current?.sendLocalOp(op);
    shareCursor();
  }

  async function renameDoc(title) {
    if (!title.trim() || title === doc.title) return;
    const res = await api(`/docs/${id}`, { method: "PATCH", body: JSON.stringify({ title }) });
    setDoc((d) => ({ ...d, title: res.doc.title }));
  }

  if (notFound) {
    return (
      <div className="editor-missing">
        <h1>Document not found</h1>
        <p>It may have been deleted, or you may not have access with this account.</p>
        <Link className="btn btn-primary" to="/app">Back to your documents</Link>
      </div>
    );
  }

  const otherPeers = peers.filter((p) => p.clientId !== clientId);
  const saveLabel =
    status !== "connected" ? (status === "reconnecting" ? "Reconnecting..." : "Connecting...")
    : pending > 0 ? "Saving..."
    : "All changes saved";

  return (
    <div className="editor-page">
      <nav className="nav nav-app">
        <div className="nav-left">
          <Link to="/app" className="back-link">&#8592; Docs</Link>
          {doc && (canEdit ? (
            <input
              className="title-input"
              defaultValue={doc.title}
              onBlur={(e) => renameDoc(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && e.target.blur()}
            />
          ) : (
            <span className="title-input readonly">{doc.title}</span>
          ))}
        </div>
        <div className="nav-actions">
          <span className={`save-state ${pending > 0 || status !== "connected" ? "busy" : ""}`}>
            {saveLabel}
          </span>
          <div className="peer-stack" title={peers.map((p) => p.name).join(", ")}>
            {peers.slice(0, 5).map((p) => (
              <span
                key={p.clientId}
                className="avatar"
                style={{ background: p.color }}
                title={`${p.name}${p.clientId === clientId ? " (you)" : ""}`}
              >
                {p.name[0]?.toUpperCase()}
              </span>
            ))}
            {peers.length > 5 && <span className="avatar more">+{peers.length - 5}</span>}
          </div>
          {doc?.role === "owner" && (
            <button className="btn btn-primary btn-sm" onClick={() => setShowShare(true)}>Share</button>
          )}
        </div>
      </nav>

      {doc && !canEdit && (
        <div className="viewer-banner">You have view-only access to this document.</div>
      )}

      <div className="editor-wrap">
        <div className="editor-surface">
          <textarea
            ref={taRef}
            className="editor-textarea"
            placeholder={canEdit ? "Start typing. Everyone in this document sees it live." : ""}
            readOnly={!canEdit}
            onInput={onInput}
            onKeyUp={shareCursor}
            onClick={shareCursor}
            onSelect={shareCursor}
            onScroll={() => setScrollTick((t) => t + 1)}
            spellCheck={false}
          />
          <RemoteCursors
            textareaRef={taRef}
            text={text}
            cursors={Object.values(cursors)}
            scrollTick={scrollTick}
          />
        </div>
        <div className="editor-foot">
          <span>{text.length.toLocaleString()} characters</span>
          <span>
            {otherPeers.length === 0
              ? "Only you are here. Share the doc to collaborate live."
              : `${otherPeers.length} ${otherPeers.length === 1 ? "person" : "people"} here with you`}
          </span>
        </div>
      </div>

      {showShare && doc && (
        <ShareModal
          doc={doc}
          onClose={() => setShowShare(false)}
          onChanged={(updated) => setDoc((d) => ({ ...d, ...updated }))}
        />
      )}
    </div>
  );
}
