/* Event bus for broadcasting collab events across server instances.

   With REDIS_URL set, events flow through Redis pub/sub so multiple
   instances can serve the same document room. Without it, a local
   EventEmitter does the job for a single instance. Each instance tags
   its messages and ignores its own, so local delivery never doubles. */

import { EventEmitter } from "node:events";
import { randomUUID } from "node:crypto";
import { REDIS_URL } from "./config.js";

export const INSTANCE_ID = randomUUID();

class LocalBus {
  name = "memory";

  constructor() {
    this.emitter = new EventEmitter();
    this.emitter.setMaxListeners(0);
  }

  async publish(channel, message) {
    this.emitter.emit(channel, message);
  }

  async subscribe(channel, handler) {
    const wrapped = (msg) => handler(msg);
    this.emitter.on(channel, wrapped);
    return () => this.emitter.off(channel, wrapped);
  }
}

class RedisBus {
  name = "redis";

  constructor(pub, sub) {
    this.pub = pub;
    this.sub = sub;
  }

  static async connect(url) {
    const { createClient } = await import("redis");
    const pub = createClient({ url, socket: { connectTimeout: 3000 } });
    const sub = pub.duplicate();
    await pub.connect();
    await sub.connect();
    return new RedisBus(pub, sub);
  }

  async publish(channel, message) {
    await this.pub.publish(channel, JSON.stringify(message));
  }

  async subscribe(channel, handler) {
    const wrapped = (raw) => handler(JSON.parse(raw));
    await this.sub.subscribe(channel, wrapped);
    return () => this.sub.unsubscribe(channel, wrapped);
  }
}

let bus = null;

export async function initBus() {
  if (REDIS_URL) {
    try {
      bus = await RedisBus.connect(REDIS_URL);
      console.log("Event bus: Redis pub/sub connected");
      return bus;
    } catch (err) {
      console.warn(`Redis unreachable (${err.message}), using in-process bus`);
    }
  }
  bus = new LocalBus();
  console.log("Event bus: in-process (set REDIS_URL to scale horizontally)");
  return bus;
}

export function getBus() {
  return bus;
}
