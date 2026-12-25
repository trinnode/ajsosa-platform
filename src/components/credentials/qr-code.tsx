"use client";
import { QRCodeSVG } from "qrcode.react";

export function CredentialQr({
  value,
  size = 112,
  title = "Credential verification QR code",
}: {
  value: string;
  size?: number;
  title?: string;
}) {
  return (
    <span className="credential-qr" role="img" aria-label={title}>
      <QRCodeSVG
        value={value}
        size={size}
        level="H"
        includeMargin
        bgColor="#fffdf9"
        fgColor="#21172d"
      />
    </span>
  );
}
