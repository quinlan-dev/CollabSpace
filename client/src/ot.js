/* Client copy of the shared OT functions. Keep in sync with
   server/src/ot.js; both sides must transform identically or
   documents will drift apart. */

export function apply(text, op) {
  const { pos, del, ins } = op;
  if (pos < 0 || pos > text.length || pos + del > text.length) {
    throw new Error("op out of bounds");
  }
  return text.slice(0, pos) + ins + text.slice(pos + del);
}

export function transform(a, b, aWins = false) {
  const aEnd = a.pos + a.del;
  const bEnd = b.pos + b.del;
  const shift = b.ins.length - b.del;

  if (a.pos === b.pos && a.del === 0 && b.del === 0) {
    return aWins ? { ...a } : { ...a, pos: a.pos + b.ins.length };
  }
  if (a.pos >= bEnd) {
    return { ...a, pos: a.pos + shift };
  }
  if (aEnd <= b.pos) {
    return { ...a };
  }

  const overlap = Math.min(aEnd, bEnd) - Math.max(a.pos, b.pos);

  if (a.pos === b.pos) {
    if (a.del > b.del) {
      return { pos: b.pos + b.ins.length, del: a.del - b.del, ins: a.ins };
    }
    if (a.del < b.del || !aWins) {
      return { pos: b.pos, del: 0, ins: a.ins };
    }
    return { pos: b.pos + b.ins.length, del: 0, ins: a.ins };
  }

  if (a.pos > b.pos) {
    return { pos: b.pos + b.ins.length, del: a.del - overlap, ins: a.ins };
  }

  let del = a.del - overlap;
  let ins = a.ins;
  if (aEnd >= bEnd && b.ins.length > 0) {
    del += b.ins.length;
    ins = a.ins + b.ins;
  }
  return { pos: a.pos, del, ins };
}

export function transformCursor(cursor, op) {
  if (cursor <= op.pos) return cursor;
  if (cursor <= op.pos + op.del) return op.pos + op.ins.length;
  return cursor + op.ins.length - op.del;
}

/* Compute the single splice that turns `oldText` into `newText`,
   which is what a textarea edit always is. */
export function diffOp(oldText, newText) {
  if (oldText === newText) return null;
  let start = 0;
  const oLen = oldText.length;
  const nLen = newText.length;
  while (start < oLen && start < nLen && oldText[start] === newText[start]) start++;
  let oEnd = oLen;
  let nEnd = nLen;
  while (oEnd > start && nEnd > start && oldText[oEnd - 1] === newText[nEnd - 1]) {
    oEnd--;
    nEnd--;
  }
  return { pos: start, del: oEnd - start, ins: newText.slice(start, nEnd) };
}
