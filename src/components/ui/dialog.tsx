"use client";
import { useEffect, useRef, ReactNode } from "react";
import { X } from "lucide-react";

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="ajsosa-native-dialog"
      onCancel={(event) => {
        event.preventDefault();
        onOpenChange(false);
      }}
      onClose={() => onOpenChange(false)}
    >
      <div className="ajsosa-dialog-header">
        <span className="workspace-kicker">AJSOSA CONFIRMATION</span>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {children}
      <button
        type="button"
        className="ajsosa-dialog-close"
        aria-label="Close dialog"
        onClick={() => onOpenChange(false)}
      >
        <X size={17} />
      </button>
    </dialog>
  );
}
