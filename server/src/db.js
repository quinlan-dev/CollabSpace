/* Data layer with two interchangeable backends.

   With MONGO_URL set, users and documents persist to MongoDB.
   Without it, an in-memory store keeps the app fully working for
   local demos and free hosting trials. Both expose the same API. */

import { randomUUID } from "node:crypto";
import { MONGO_URL } from "./config.js";

function newId() {
  return randomUUID().replaceAll("-", "").slice(0, 20);
}

/* ---------- in-memory backend ---------- */

class MemoryBackend {
  name = "memory";

  constructor() {
    this.users = new Map();
    this.docs = new Map();
  }

  async createUser({ name, email, passwordHash }) {
    const user = { _id: newId(), name, email, passwordHash, createdAt: new Date() };
    this.users.set(user._id, user);
    return user;
  }

  async findUserByEmail(email) {
    for (const u of this.users.values()) if (u.email === email) return u;
    return null;
  }

  async findUserById(id) {
    return this.users.get(id) || null;
  }

  async createDoc({ title, ownerId, ownerEmail }) {
    const doc = {
      _id: newId(),
      title,
      ownerId,
      ownerEmail,
      content: "",
      members: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.docs.set(doc._id, doc);
    return doc;
  }

  async getDoc(id) {
    return this.docs.get(id) || null;
  }

  async listDocsFor(userId, email) {
    return [...this.docs.values()]
      .filter((d) => d.ownerId === userId || d.members.some((m) => m.email === email))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async updateDoc(id, fields) {
    const doc = this.docs.get(id);
    if (!doc) return null;
    Object.assign(doc, fields, { updatedAt: new Date() });
    return doc;
  }

  async deleteDoc(id) {
    this.docs.delete(id);
  }

  async setMember(id, email, role) {
    const doc = this.docs.get(id);
    if (!doc) return null;
    doc.members = doc.members.filter((m) => m.email !== email);
    if (role) doc.members.push({ email, role });
    doc.updatedAt = new Date();
    return doc;
  }
}

/* ---------- mongodb backend ---------- */

class MongoBackend {
  name = "mongodb";

  constructor(client) {
    const db = client.db("collabspace");
    this.users = db.collection("users");
    this.docs = db.collection("documents");
  }

  static async connect(url) {
    const { MongoClient } = await import("mongodb");
    const client = new MongoClient(url, { serverSelectionTimeoutMS: 5000 });
    await client.connect();
    const backend = new MongoBackend(client);
    await backend.users.createIndex({ email: 1 }, { unique: true });
    await backend.docs.createIndex({ ownerId: 1 });
    await backend.docs.createIndex({ "members.email": 1 });
    return backend;
  }

  async createUser({ name, email, passwordHash }) {
    const user = { _id: newId(), name, email, passwordHash, createdAt: new Date() };
    await this.users.insertOne(user);
    return user;
  }

  async findUserByEmail(email) {
    return this.users.findOne({ email });
  }

  async findUserById(id) {
    return this.users.findOne({ _id: id });
  }

  async createDoc({ title, ownerId, ownerEmail }) {
    const doc = {
      _id: newId(),
      title,
      ownerId,
      ownerEmail,
      content: "",
      members: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    await this.docs.insertOne(doc);
    return doc;
  }

  async getDoc(id) {
    return this.docs.findOne({ _id: id });
  }

  async listDocsFor(userId, email) {
    return this.docs
      .find({ $or: [{ ownerId: userId }, { "members.email": email }] })
      .sort({ updatedAt: -1 })
      .toArray();
  }

  async updateDoc(id, fields) {
    await this.docs.updateOne({ _id: id }, { $set: { ...fields, updatedAt: new Date() } });
    return this.getDoc(id);
  }

  async deleteDoc(id) {
    await this.docs.deleteOne({ _id: id });
  }

  async setMember(id, email, role) {
    await this.docs.updateOne({ _id: id }, { $pull: { members: { email } } });
    if (role) {
      await this.docs.updateOne(
        { _id: id },
        { $push: { members: { email, role } }, $set: { updatedAt: new Date() } }
      );
    }
    return this.getDoc(id);
  }
}

/* ---------- shared helpers ---------- */

export function roleFor(doc, user) {
  if (!doc || !user) return null;
  if (doc.ownerId === user._id) return "owner";
  const member = doc.members.find((m) => m.email === user.email);
  return member ? member.role : null;
}

export const CAN_EDIT = new Set(["owner", "editor"]);

let backend = null;

export async function initDb() {
  if (MONGO_URL) {
    try {
      backend = await MongoBackend.connect(MONGO_URL);
      console.log("Database: MongoDB connected");
      return backend;
    } catch (err) {
      console.warn(`MongoDB unreachable (${err.message}), falling back to in-memory store`);
    }
  }
  backend = new MemoryBackend();
  console.log("Database: in-memory store (set MONGO_URL for persistence)");
  return backend;
}

export function db() {
  return backend;
}
