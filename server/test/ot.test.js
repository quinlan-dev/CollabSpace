import test from "node:test";
import assert from "node:assert/strict";
import { apply, transform, transformCursor } from "../src/ot.js";

/* Convergence check: applying b then transform(a,b) must equal
   applying a then transform(b,a) with the opposite tie side. */
function converge(text, a, b) {
  const serverSide = apply(apply(text, b), transform(a, b, false));
  const clientSide = apply(apply(text, a), transform(b, a, true));
  assert.equal(serverSide, clientSide);
  return serverSide;
}

test("apply inserts and deletes", () => {
  assert.equal(apply("hello", { pos: 5, del: 0, ins: " world" }), "hello world");
  assert.equal(apply("hello world", { pos: 5, del: 6, ins: "" }), "hello");
  assert.equal(apply("abc", { pos: 1, del: 1, ins: "XY" }), "aXYc");
});

test("apply rejects out of bounds ops", () => {
  assert.throws(() => apply("abc", { pos: 4, del: 0, ins: "x" }));
  assert.throws(() => apply("abc", { pos: 2, del: 5, ins: "" }));
});

test("independent ops converge", () => {
  const out = converge("0123456789", { pos: 1, del: 0, ins: "A" }, { pos: 8, del: 1, ins: "" });
  assert.equal(out, "0A1234567" + "9");
});

test("insert-insert tie at same position converges", () => {
  const out = converge("abc", { pos: 1, del: 0, ins: "XX" }, { pos: 1, del: 0, ins: "YY" });
  assert.equal(out, "aYYXXbc");
});

test("overlapping deletes converge", () => {
  converge("0123456789", { pos: 2, del: 5, ins: "" }, { pos: 4, del: 4, ins: "" });
  converge("0123456789", { pos: 0, del: 10, ins: "" }, { pos: 3, del: 3, ins: "" });
  converge("0123456789", { pos: 2, del: 3, ins: "" }, { pos: 2, del: 5, ins: "" });
});

test("delete spanning a concurrent replace keeps the replacement text", () => {
  const out = converge("0123456789ABC", { pos: 0, del: 10, ins: "" }, { pos: 2, del: 3, ins: "x" });
  assert.equal(out, "xABC");
});

test("replace overlapping replace converges", () => {
  converge("0123456789", { pos: 0, del: 10, ins: "Z" }, { pos: 2, del: 3, ins: "x" });
  converge("0123456789", { pos: 2, del: 4, ins: "" }, { pos: 4, del: 4, ins: "Y" });
  converge("0123456789", { pos: 2, del: 3, ins: "A" }, { pos: 2, del: 3, ins: "B" });
});

test("typing inside a region another user deletes survives", () => {
  const out = converge("0123456789", { pos: 1, del: 8, ins: "" }, { pos: 5, del: 0, ins: "hi" });
  assert.equal(out, "0hi9");
});

test("insert at the boundary of a delete converges", () => {
  converge("0123456789", { pos: 2, del: 5, ins: "" }, { pos: 2, del: 0, ins: "x" });
  converge("0123456789", { pos: 2, del: 5, ins: "" }, { pos: 7, del: 0, ins: "x" });
});

test("random op fuzzing converges", () => {
  const alphabet = "abcdefg";
  let seed = 42;
  const rand = (n) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed % n;
  };
  const randomOp = (len) => {
    const pos = rand(len + 1);
    const del = rand(len - pos + 1);
    const ins = rand(3) === 0 ? "" : alphabet[rand(alphabet.length)].repeat(rand(4) + 1);
    return { pos, del, ins };
  };
  for (let i = 0; i < 2000; i++) {
    const text = "x".repeat(rand(20) + 1).replace(/x/g, () => alphabet[rand(7)]);
    const a = randomOp(text.length);
    const b = randomOp(text.length);
    converge(text, a, b);
  }
});

test("cursor transforms across ops", () => {
  assert.equal(transformCursor(5, { pos: 2, del: 0, ins: "ab" }), 7);
  assert.equal(transformCursor(1, { pos: 2, del: 0, ins: "ab" }), 1);
  assert.equal(transformCursor(5, { pos: 2, del: 4, ins: "" }), 2);
  assert.equal(transformCursor(8, { pos: 2, del: 4, ins: "x" }), 5);
});
