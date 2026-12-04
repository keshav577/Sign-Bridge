"use client";
import { useEffect, useRef } from "react";

/* =====================================================================
   AutoScrollBox
   A box with a maximum height that scrolls when the text gets long.
   While new words keep arriving it follows the newest words at the bottom.
   If the person scrolls up to read earlier text, it stops following until
   they scroll back to the bottom.
   ===================================================================== */

export default function AutoScrollBox({ children, watch, className = "", maxHeight = "max-h-52" }) {
  const ref = useRef(null);
  const stickRef = useRef(true);

  function onScroll() {
    const el = ref.current;
    if (!el) return;
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
  }

  useEffect(() => {
    const el = ref.current;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [watch]);

  return (
    <div ref={ref} onScroll={onScroll} className={`${maxHeight} overflow-y-auto overscroll-contain pr-2 ${className}`}>
      {children}
    </div>
  );
}
