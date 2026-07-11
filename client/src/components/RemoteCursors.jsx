/* Renders named, color-coded carets for everyone else in the document.

   A hidden mirror div reproduces the textarea's exact text layout with
   zero-width marker spans at each remote caret index. The markers'
   offsets, minus the textarea's scroll, give pixel positions for the
   caret flags drawn in the overlay. */

import { useLayoutEffect, useRef, useState } from "react";

const MIRRORED_STYLES = [
  "fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing",
  "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
  "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth",
  "boxSizing", "whiteSpace", "overflowWrap", "wordBreak", "tabSize",
];

export default function RemoteCursors({ textareaRef, text, cursors, scrollTick }) {
  const mirrorRef = useRef(null);
  const [positions, setPositions] = useState([]);

  const sorted = [...cursors].sort((a, b) => a.pos - b.pos);

  useLayoutEffect(() => {
    const ta = textareaRef.current;
    const mirror = mirrorRef.current;
    if (!ta || !mirror) return;

    const style = getComputedStyle(ta);
    for (const prop of MIRRORED_STYLES) mirror.style[prop] = style[prop];
    mirror.style.width = `${ta.clientWidth}px`;

    const markers = mirror.querySelectorAll("[data-marker]");
    const next = [];
    markers.forEach((marker, i) => {
      next.push({
        ...sorted[i],
        top: marker.offsetTop - ta.scrollTop,
        left: marker.offsetLeft - ta.scrollLeft,
        height: parseFloat(style.lineHeight) || 20,
      });
    });
    setPositions(next);
  }, [text, JSON.stringify(sorted.map((c) => [c.clientId, c.pos])), scrollTick]);

  // build mirror content: text split at each caret index
  const segments = [];
  let last = 0;
  sorted.forEach((c, i) => {
    const pos = Math.max(0, Math.min(c.pos, text.length));
    segments.push(text.slice(last, pos));
    segments.push(<span key={`m${i}`} data-marker="true" />);
    last = pos;
  });
  segments.push(text.slice(last));

  return (
    <>
      <div ref={mirrorRef} className="cursor-mirror" aria-hidden="true">
        {segments}
      </div>
      <div className="cursor-overlay" aria-hidden="true">
        {positions.map((p) => (
          <div
            key={p.clientId}
            className="remote-caret"
            style={{ top: p.top, left: p.left, height: p.height, background: p.color }}
          >
            <span className="remote-flag" style={{ background: p.color }}>{p.name}</span>
          </div>
        ))}
      </div>
    </>
  );
}
