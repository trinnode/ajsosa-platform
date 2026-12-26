"use client";

export default function PrintCredentialButton() {
  return <button type="button" className="button button-dark print-credential-button" onClick={() => window.print()}>Print or save as PDF</button>;
}
