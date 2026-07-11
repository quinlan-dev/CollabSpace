import { Router } from "express";
import { db, roleFor, CAN_EDIT } from "./db.js";
import { authRequired } from "./auth.js";

export const docsRouter = Router();
docsRouter.use(authRequired);

function summary(doc, user) {
  return {
    id: doc._id,
    title: doc.title,
    role: roleFor(doc, user),
    ownerEmail: doc.ownerEmail,
    members: doc.members,
    updatedAt: doc.updatedAt,
    createdAt: doc.createdAt,
    preview: (doc.content || "").slice(0, 160),
  };
}

async function loadWithAccess(req, res, minRoles) {
  const doc = await db().getDoc(req.params.id);
  const role = roleFor(doc, req.user);
  if (!doc || !role) {
    res.status(404).json({ error: "Document not found" });
    return null;
  }
  if (minRoles && !minRoles.has(role)) {
    res.status(403).json({ error: "You do not have permission to do that" });
    return null;
  }
  return doc;
}

docsRouter.get("/", async (req, res) => {
  const docs = await db().listDocsFor(req.user._id, req.user.email);
  res.json({ docs: docs.map((d) => summary(d, req.user)) });
});

docsRouter.post("/", async (req, res) => {
  const title = (req.body?.title || "Untitled").trim().slice(0, 120) || "Untitled";
  const doc = await db().createDoc({
    title,
    ownerId: req.user._id,
    ownerEmail: req.user.email,
  });
  res.status(201).json({ doc: summary(doc, req.user) });
});

docsRouter.get("/:id", async (req, res) => {
  const doc = await loadWithAccess(req, res);
  if (!doc) return;
  res.json({ doc: { ...summary(doc, req.user), content: doc.content } });
});

docsRouter.patch("/:id", async (req, res) => {
  const doc = await loadWithAccess(req, res, CAN_EDIT);
  if (!doc) return;
  const title = (req.body?.title || "").trim().slice(0, 120);
  if (!title) return res.status(422).json({ error: "Title cannot be empty" });
  const updated = await db().updateDoc(doc._id, { title });
  res.json({ doc: summary(updated, req.user) });
});

docsRouter.delete("/:id", async (req, res) => {
  const doc = await loadWithAccess(req, res, new Set(["owner"]));
  if (!doc) return;
  await db().deleteDoc(doc._id);
  res.status(204).end();
});

docsRouter.post("/:id/share", async (req, res) => {
  const doc = await loadWithAccess(req, res, new Set(["owner"]));
  if (!doc) return;
  const email = (req.body?.email || "").trim().toLowerCase();
  const role = req.body?.role;
  if (!email.includes("@") || !["editor", "viewer"].includes(role)) {
    return res.status(422).json({ error: "A valid email and a role of editor or viewer are required" });
  }
  if (email === doc.ownerEmail) {
    return res.status(422).json({ error: "The owner already has full access" });
  }
  const updated = await db().setMember(doc._id, email, role);
  res.json({ doc: summary(updated, req.user) });
});

docsRouter.delete("/:id/share/:email", async (req, res) => {
  const doc = await loadWithAccess(req, res, new Set(["owner"]));
  if (!doc) return;
  const updated = await db().setMember(doc._id, req.params.email.toLowerCase(), null);
  res.json({ doc: summary(updated, req.user) });
});
