"use client";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { ReactNode } from "react";

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export function DialogContent({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="ajsosa-dialog-overlay" />
      <DialogPrimitive.Content className={`ajsosa-dialog-content ${className}`}>
        {children}
        <DialogPrimitive.Close className="ajsosa-dialog-close" aria-label="Close dialog">
          <X size={17} />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export const DialogTitle = DialogPrimitive.Title;
export const DialogDescription = DialogPrimitive.Description;
export const DialogHeader = ({ children }: { children: ReactNode }) => (
  <div className="ajsosa-dialog-header">{children}</div>
);
export const DialogFooter = ({ children }: { children: ReactNode }) => (
  <div className="ajsosa-dialog-footer">{children}</div>
);
