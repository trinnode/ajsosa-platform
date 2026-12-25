import Link from "next/link";
export default function LoginPage() {
  return <main className="simple-page auth-page"><span className="eyebrow">MEMBER ACCESS</span><h1>Your community,<br /><em>closer than ever.</em></h1><p>Member authentication is part of the next implementation stage. The secure sign in experience will connect to verified member accounts.</p><Link className="button button-dark" href="/register">Continue to membership ↗</Link><Link className="underlined-link" href="/">Back to public website</Link></main>;
}