"use client";
import { useCallback, useEffect, useRef, type PointerEvent, type ReactNode } from "react";

const CLOSE_MS = 200;

// Bottom sheet on the native dialog: focus is trapped, Escape and a tap outside close it, and the
// handle can be dragged down with a thumb. Opening and closing both animate.
export default function Sheet({ open, title, onClose, hideClose, action, children }: { open: boolean; title: string; onClose: () => void; hideClose?: boolean; action?: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; t: number; dy: number } | null>(null);

  // Animates out, then removes the dialog from the screen (which fires onClose).
  const close = useCallback(() => {
    const d = ref.current;
    if (!d || !d.open) return;
    d.classList.add("wg-sheet-closing");
    window.setTimeout(() => {
      d.classList.remove("wg-sheet-closing");
      d.close();
    }, CLOSE_MS);
  }, []);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) close();
  }, [open, close]);

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    // Capturing the pointer would steal the tap from a button in the header.
    if ((e.target as Element).closest("button")) return;
    drag.current = { y: e.clientY, t: performance.now(), dy: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (bodyRef.current) bodyRef.current.style.transition = "none";
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const g = drag.current;
    if (!g || !bodyRef.current) return;
    g.dy = Math.max(0, e.clientY - g.y);
    bodyRef.current.style.transform = `translateY(${g.dy}px)`;
  }

  function onPointerUp() {
    const g = drag.current;
    drag.current = null;
    const body = bodyRef.current;
    const d = ref.current;
    if (!g || !body || !d) return;
    const speed = g.dy / Math.max(1, performance.now() - g.t); // px per ms
    if (g.dy > 96 || (speed > 0.6 && g.dy > 24)) {
      // Slide the rest of the way down, then remove the dialog.
      body.style.transition = `transform ${CLOSE_MS}ms ease-in`;
      body.style.transform = "translateY(100%)";
      window.setTimeout(() => {
        body.style.transition = "";
        body.style.transform = "";
        d.close();
      }, CLOSE_MS);
    } else {
      // Not far enough: spring back.
      body.style.transition = "transform .2s ease-out";
      body.style.transform = "";
    }
  }

  return (
    <dialog
      ref={ref}
      className="wg-sheet-dialog"
      aria-label={title}
      onClose={onClose}
      onCancel={(e) => { e.preventDefault(); close(); }}
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}
    >
      <div className="wg-sheet-body" ref={bodyRef}>
        <div
          className="wg-sheet-handle"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <div className="wg-sheet-grip" aria-hidden="true" />
          <div className="wg-sheet-top">
            <h2 className="wg-sheet-title">{title}</h2>
            {action}
            <button type="button" className={hideClose ? "wg-visually-hidden" : "wg-bell-close"} onClick={close} aria-label="Close">×</button>
          </div>
        </div>
        {open && children}
      </div>
    </dialog>
  );
}
