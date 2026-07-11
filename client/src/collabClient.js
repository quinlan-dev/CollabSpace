/* WebSocket client for a document room, implementing the client half
   of the OT protocol.

   Local edits go out one at a time: a single op in flight, the rest
   queued. Incoming server ops are transformed over the in-flight op
   and the queue (server side wins ties), while the local ops are
   transformed the other way so they stay valid for when their turn
   comes. Acks bump the known server revision and release the queue. */

import { transform } from "./ot.js";

export class CollabClient {
  constructor({ docId, token, onInit, onRemoteOp, onPeers, onCursor, onStatus, onResync, onPending }) {
    this.onPending = onPending;
    this.docId = docId;
    this.token = token;
    this.onInit = onInit;
    this.onRemoteOp = onRemoteOp;
    this.onPeers = onPeers;
    this.onCursor = onCursor;
    this.onStatus = onStatus;
    this.onResync = onResync;

    this.rev = 0;
    this.inflight = null;
    this.outbox = [];
    this.closed = false;
    this.retryDelay = 500;

    this.connect();
  }

  connect() {
    const proto = location.protocol === "https:" ? "wss" : "ws";
    const url = `${proto}://${location.host}/ws?docId=${this.docId}&token=${encodeURIComponent(this.token)}`;
    this.ws = new WebSocket(url);
    this.onStatus?.("connecting");

    this.ws.onopen = () => {
      this.retryDelay = 500;
    };

    this.ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      this.handle(msg);
    };

    this.ws.onclose = (event) => {
      if (this.closed || event.code === 4403 || event.code === 4404) {
        this.onStatus?.("closed");
        return;
      }
      this.onStatus?.("reconnecting");
      setTimeout(() => this.connect(), this.retryDelay);
      this.retryDelay = Math.min(this.retryDelay * 2, 8000);
    };
  }

  handle(msg) {
    switch (msg.type) {
      case "init":
        this.rev = msg.rev;
        this.inflight = null;
        this.outbox = [];
        this.onStatus?.("connected");
        this.onInit(msg);
        break;

      case "ack":
        this.rev = msg.rev;
        this.inflight = null;
        this.flush();
        this.onPending?.(this.pendingCount);
        break;

      case "op": {
        // rebase the incoming op over our unacknowledged local ops,
        // and rebase those local ops over it
        let incoming = msg.op;
        if (this.inflight) {
          const mine = this.inflight;
          this.inflight = transform(mine, incoming, false);
          incoming = transform(incoming, mine, true);
        }
        this.outbox = this.outbox.map((mine) => {
          const rebased = transform(mine, incoming, false);
          incoming = transform(incoming, mine, true);
          return rebased;
        });
        this.rev = msg.rev;
        this.onRemoteOp(incoming, msg);
        break;
      }

      case "peers":
        this.onPeers?.(msg.peers);
        break;

      case "cursor":
        this.onCursor?.(msg);
        break;

      case "resync":
        this.rev = msg.rev;
        this.inflight = null;
        this.outbox = [];
        this.onResync?.(msg);
        break;

      case "error":
        this.onStatus?.("error", msg.error);
        break;
    }
  }

  sendLocalOp(op) {
    if (this.inflight) {
      this.outbox.push(op);
    } else {
      this.inflight = op;
      this.send({ type: "op", baseRev: this.rev, op });
    }
    this.onPending?.(this.pendingCount);
  }

  flush() {
    if (!this.inflight && this.outbox.length > 0) {
      this.inflight = this.outbox.shift();
      this.send({ type: "op", baseRev: this.rev, op: this.inflight });
    }
  }

  sendCursor(pos, end) {
    this.send({ type: "cursor", pos, end });
  }

  send(msg) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  get pendingCount() {
    return (this.inflight ? 1 : 0) + this.outbox.length;
  }

  close() {
    this.closed = true;
    this.ws?.close();
  }
}
