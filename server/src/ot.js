/* Operational transformation for plain text.

   Every edit is a single splice: at position `pos`, delete `del`
   characters, then insert `ins`. The server holds the authoritative
   revision number. When an op arrives that was made against an older
   revision, it is transformed over every op that landed since, then
   applied and broadcast.

   transform(a, b, aWins) answers: op `a` was made against the same
   text as op `b`, but `b` got applied first. Where does `a` land now?
   `aWins` breaks ties when both ops insert at the same spot; the op
   the server serialized first always wins, so the server transforms
   incoming ops with aWins=false and clients transform the incoming
   server op against their pending op with aWins=true. */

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

  // two pure inserts at the same spot: the winner's text goes first
  if (a.pos === b.pos && a.del === 0 && b.del === 0) {
    return aWins ? { ...a } : { ...a, pos: a.pos + b.ins.length };
  }

  // a sits entirely after b's range: slide it by b's net length change
  if (a.pos >= bEnd) {
    return { ...a, pos: a.pos + shift };
  }

  // a sits entirely before b's range: untouched
  if (aEnd <= b.pos) {
    return { ...a };
  }

  // the deletion ranges overlap; b already removed the shared part
  const overlap = Math.min(aEnd, bEnd) - Math.max(a.pos, b.pos);

  // both delete from the same start. Whichever op deletes further has
  // leftover deleting to do after b's insert; the shorter one keeps
  // only its insert, placed before. Equal spans fall back to the tie side.
  if (a.pos === b.pos) {
    if (a.del > b.del) {
      return { pos: b.pos + b.ins.length, del: a.del - b.del, ins: a.ins };
    }
    if (a.del < b.del || !aWins) {
      return { pos: b.pos, del: 0, ins: a.ins };
    }
    return { pos: b.pos + b.ins.length, del: 0, ins: a.ins };
  }

  // a starts inside b's deleted range
  if (a.pos > b.pos) {
    return { pos: b.pos + b.ins.length, del: a.del - overlap, ins: a.ins };
  }

  // a starts before b's range. If a's deletion swallows b's insert,
  // delete through it and put b's text back so nothing typed by the
  // other user is silently lost.
  let del = a.del - overlap;
  let ins = a.ins;
  if (aEnd >= bEnd && b.ins.length > 0) {
    del += b.ins.length;
    ins = a.ins + b.ins;
  }
  return { pos: a.pos, del, ins };
}

/* Shift a caret position across an op, used for remote cursors. */
export function transformCursor(cursor, op) {
  if (cursor <= op.pos) return cursor;
  if (cursor <= op.pos + op.del) return op.pos + op.ins.length;
  return cursor + op.ins.length - op.del;
}

export function isValidOp(op) {
  return (
    !!op &&
    Number.isInteger(op.pos) &&
    op.pos >= 0 &&
    Number.isInteger(op.del) &&
    op.del >= 0 &&
    typeof op.ins === "string" &&
    op.ins.length <= 100000
  );
}
