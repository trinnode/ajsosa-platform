import Link from "next/link";
export default function NotFound() {
  return <main className="not-found"><span>404 / PAGE NOT FOUND</span><h1>This page has<br /><em>lost its way.</em></h1><p>The page may have moved, or the address may not be right.</p><Link href="/" className="button button-dark">Return to AJSOSA <span>↗</span></Link></main>;
}