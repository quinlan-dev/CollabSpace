/* Real-time collaboration hub.

   Each open document is a room holding the authoritative text and
   revision number. Clients send splice ops tagged with the revision
   they were based on; the server transforms them over anything that
   landed since, applies them, and fans them out. Cursor positions and
   presence ride the same socket. Ops are mirrored onto the event bus
   so other server instances serving the same room stay in sync. */

import { WebSocketServer } from "ws";
import { verifyToken } from "./auth.js";
import { db, roleFor, CAN_EDIT } from "./db.js";
import { getBus, INSTANCE_ID } from "./bus.js";
import { apply, transform, isValidOp } from "./ot.js";

const HISTORY_LIMIT = 500;
const SAVE_DEBOUNCE_MS = 1500;
const COLORS = ["#f472b6", "#38bdf8", "#a3e635", "#fbbf24", "#c084fc", "#fb7185", "#34d399", "#f97316"];

const rooms = new Map();
let clientSeq = 0;

async function getRoom(docId) {
  let room = rooms.get(docId);
  if (room) return room;

  const doc = await db().getDoc(docId);
  if (!doc) return null;

  room = {
    docId,
    text: doc.content || "",
    revision: 0,
    history: [],
    clients: new Set(),
    saveTimer: null,
    unsubscribe: null,
  };
  rooms.set(docId, room);

  room.unsubscribe = await getBus().subscribe(`doc:${docId}`, (msg) => {
    if (msg.instance === INSTANCE_ID) return;
    if (msg.kind === "op") {
      room.text = apply(room.text, msg.op);
      room.revision = msg.rev;
      room.history.push(msg.op);
      trimHistory(room);
      broadcast(room, { type: "op", op: msg.op, rev: msg.rev, from: msg.from }, null);
      scheduleSave(room);
    } else if (msg.kind === "cursor") {
      broadcast(room, msg.payload, null);
    }
  });

  return room;
}

function trimHistory(room) {
  if (room.history.length > HISTORY_LIMIT) {
    room.history.splice(0, room.history.length - HISTORY_LIMIT);
  }
}

function scheduleSave(room) {
  clearTimeout(room.saveTimer);
  room.saveTimer = setTimeout(() => saveRoom(room), SAVE_DEBOUNCE_MS);
}

async function saveRoom(room) {
  clearTimeout(room.saveTimer);
  room.saveTimer = null;
  try {
    await db().updateDoc(room.docId, { content: room.text });
  } catch (err) {
    console.error(`Failed to save document ${room.docId}:`, err.message);
  }
}

function send(ws, msg) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}

function broadcast(room, msg, exceptWs) {
  for (const client of room.clients) {
    if (client !== exceptWs) send(client, msg);
  }
}

function peerList(room) {
  return [...room.clients].map((c) => ({
    clientId: c.meta.clientId,
    name: c.meta.user.name,
    email: c.meta.user.email,
    color: c.meta.color,
    role: c.meta.role,
  }));
}

async function closeRoom(room) {
  room.unsubscribe?.();
  await saveRoom(room);
  rooms.delete(room.docId);
}

function handleOp(room, ws, msg) {
  if (!CAN_EDIT.has(ws.meta.role)) {
    return send(ws, { type: "error", error: "You have view-only access" });
  }
  if (!isValidOp(msg.op) || !Number.isInteger(msg.baseRev)) {
    return send(ws, { type: "error", error: "Malformed operation" });
  }

  const behind = room.revision - msg.baseRev;
  if (behind < 0 || behind > room.history.length) {
    // client is too far behind for the retained history, hard resync
    return send(ws, { type: "resync", text: room.text, rev: room.revision });
  }

  let op = msg.op;
  for (let i = room.history.length - behind; i < room.history.length; i++) {
    op = transform(op, room.history[i], false);
  }

  try {
    room.text = apply(room.text, op);
  } catch {
    return send(ws, { type: "resync", text: room.text, rev: room.revision });
  }

  room.revision += 1;
  room.history.push(op);
  trimHistory(room);

  send(ws, { type: "ack", rev: room.revision });
  const out = { type: "op", op, rev: room.revision, from: ws.meta.clientId };
  broadcast(room, out, ws);
  getBus().publish(`doc:${room.docId}`, {
    kind: "op",
    instance: INSTANCE_ID,
    op,
    rev: room.revision,
    from: ws.meta.clientId,
  });
  scheduleSave(room);
}

function handleCursor(room, ws, msg) {
  const payload = {
    type: "cursor",
    clientId: ws.meta.clientId,
    name: ws.meta.user.name,
    color: ws.meta.color,
    pos: msg.pos,
    end: msg.end,
  };
  broadcast(room, payload, ws);
  getBus().publish(`doc:${room.docId}`, { kind: "cursor", instance: INSTANCE_ID, payload });
}

export function attachCollab(server) {
  const wss = new WebSocketServer({ server, path: "/ws" });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.isAlive === false) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, 30000);
  wss.on("close", () => clearInterval(heartbeat));

  wss.on("connection", async (ws, req) => {
    ws.isAlive = true;
    ws.on("pong", () => (ws.isAlive = true));

    const params = new URL(req.url, "http://localhost").searchParams;
    const payload = verifyToken(params.get("token") || "");
    const docId = params.get("docId");

    const user = payload && (await db().findUserById(payload.sub));
    const doc = docId && (await db().getDoc(docId));
    const role = user && doc ? roleFor(doc, user) : null;

    if (!role) {
      send(ws, { type: "error", error: "No access to this document" });
      return ws.close(4403);
    }

    const room = await getRoom(docId);
    if (!room) return ws.close(4404);

    ws.meta = {
      clientId: `c${++clientSeq}-${INSTANCE_ID.slice(0, 6)}`,
      user,
      role,
      color: COLORS[room.clients.size % COLORS.length],
    };
    room.clients.add(ws);

    send(ws, {
      type: "init",
      text: room.text,
      rev: room.revision,
      role,
      clientId: ws.meta.clientId,
      peers: peerList(room),
    });
    broadcast(room, { type: "peers", peers: peerList(room) }, ws);

    ws.on("message", (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      if (msg.type === "op") handleOp(room, ws, msg);
      else if (msg.type === "cursor") handleCursor(room, ws, msg);
    });

    ws.on("close", () => {
      room.clients.delete(ws);
      broadcast(room, { type: "peers", peers: peerList(room) }, null);
      if (room.clients.size === 0) closeRoom(room);
    });
  });

  return wss;
}
