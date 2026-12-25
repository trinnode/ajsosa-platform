import Link from "next/link";
const sets = ["1999","2000","2001","2002","2003","2004","2006","2007","2008","2009","2010","2014","2016"];
export default function CommunityPage() {
  return <main className="simple-page"><span className="eyebrow">THE AJSOSA COMMUNITY</span><h1>Find your <em>people.</em></h1><p>Choose your graduating set to discover its community space. Member information will only be shown according to each member&apos;s privacy settings.</p><div className="set-list">{sets.map((set) => <Link href="/login" key={set}><span>SET {set}</span><b>Explore set ↗</b></Link>)}</div><Link className="underlined-link" href="/">Back to home</Link></main>;
}