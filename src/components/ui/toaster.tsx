"use client";
import { Toaster as SonnerToaster } from "sonner";

export function Toaster() {
  return (
    <SonnerToaster
      position="bottom-right"
      closeButton
      richColors
      duration={4200}
      toastOptions={{
        classNames: {
          toast: "ajsosa-toast",
          title: "ajsosa-toast-title",
          description: "ajsosa-toast-description",
          success: "ajsosa-toast-success",
          error: "ajsosa-toast-error",
          warning: "ajsosa-toast-warning",
          info: "ajsosa-toast-info",
          closeButton: "ajsosa-toast-close",
        },
      }}
    />
  );
}
