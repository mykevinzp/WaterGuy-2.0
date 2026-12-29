"use client";
import { useEffect, useRef, type ReactNode } from "react";

// Bottom sheet on the native dialog: focus is trapped, Escape and a tap outside close it.
export default function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="wg-sheet-dialog"
      aria-label={title}
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="wg-sheet-body">
        <div className="wg-sheet-grip" aria-hidden="true" />
        <div className="wg-sheet-top">
          <h2 className="wg-sheet-title">{title}</h2>
          <button type="button" className="wg-bell-close" onClick={onClose} aria-label="Close">×</button>
        </div>
        {open && children}
      </div>
    </dialog>
  );
}
