import Link from "next/link";
export default function NewsPage() {
  return <main className="simple-page"><span className="eyebrow">THE AJSOSA JOURNAL</span><h1>News, notices<br />and <em>shared moments.</em></h1><p>Official association announcements and community updates will appear here. Published notices will carry their author, publication date and archive history.</p><Link className="button button-dark" href="/">Return to AJSOSA ↗</Link></main>;
}