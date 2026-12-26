"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Vote, CheckCircle2, Clock3, LoaderCircle, Send, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

type Candidate = { id: string; name: string; manifesto: string | null };
type Office = { id: string; title: string; myNomination: { id: string; status: string } | null; candidates: Candidate[] };
type Election = {
  id: string; title: string; description: string | null; scopeType: string; status: string;
  nominationStartsAt: string | null; nominationEndsAt: string | null; startsAt: string; endsAt: string;
  minimumAttendance: number; requireDuesCurrent: boolean; allowOnlineVoting: boolean; allowPhysicalVoting: boolean; eligible: boolean; eligibilityReason: string | null;
  hasVoted: boolean; offices: Office[];
};

export default function ElectionCentre() {
  const [elections, setElections] = useState<Election[]>([]);
  const [manifestos, setManifestos] = useState<Record<string, string>>({});
  const [selections, setSelections] = useState<Record<string, Record<string, string>>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [now, setNow] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/me/elections", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Election information could not be loaded.");
      setElections(result.elections);
      setNow(Date.now());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Election information could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function nominate(election: Election, office: Office) {
    const key = election.id + ":" + office.id;
    setBusy(key);
    try {
      const response = await fetch("/api/elections/" + election.id + "/nominations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ officeId: office.id, manifesto: manifestos[office.id] || undefined }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Nomination could not be submitted.");
      toast.success("Nomination submitted", { description: office.title + " · Awaiting review" });
      await load();
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Nomination could not be submitted.";
      setError(message);
      toast.error("Nomination not submitted", { description: message });
    } finally {
      setBusy("");
    }
  }

  async function castBallot(election: Election) {
    const choices = selections[election.id] || {};
    setBusy(election.id);
    try {
      const response = await fetch("/api/elections/" + election.id + "/ballot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ votes: election.offices.map(office => ({ officeId: office.id, candidateId: choices[office.id] || null })) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Ballot could not be recorded.");
      toast.success("Your ballot has been recorded", { description: "Receipt " + result.ballot.receipt });
      await load();
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Ballot could not be recorded.";
      setError(message);
      toast.error("Ballot not recorded", { description: message });
    } finally {
      setBusy("");
    }
  }

  return <section className="election-centre">
    <div className="member-management-heading"><div><span className="workspace-kicker">ASSOCIATION DEMOCRACY</span><h2>Your voice, properly counted.</h2><p>Review election notices, submit nominations and cast one private ballot when voting opens.</p></div><Vote size={22}/></div>
    {error && <p className="auth-error" role="alert">{error}</p>}
    {loading ? <p className="workspace-empty"><LoaderCircle className="spin-icon" size={17}/> Loading election records…</p> : elections.length === 0 ? <div className="news-empty"><h3>No current elections.</h3><p>Published nominations and voting periods will appear here when announced.</p></div> : elections.map(election => {
      const votingOpen = election.status === "OPEN" && election.allowOnlineVoting && now >= new Date(election.startsAt).getTime() && now < new Date(election.endsAt).getTime();
      const nominationsOpen = election.status === "NOMINATIONS" && now >= new Date(election.nominationStartsAt || 0).getTime() && now < new Date(election.nominationEndsAt || election.startsAt).getTime();
      return <article className="election-card" key={election.id}>
        <div className="election-card-head"><div><span className="workspace-kicker">{election.scopeType === "SET" ? "GRADUATING SET ELECTION" : "ASSOCIATION ELECTION"}</span><h3>{election.title}</h3></div><span className={"announcement-status "+election.status.toLowerCase()}>{election.status}</span></div>
        {election.description && <p className="election-description">{election.description}</p>}
        <div className="election-dates"><span><Clock3 size={13}/> Voting {new Date(election.startsAt).toLocaleString("en-GB")} to {new Date(election.endsAt).toLocaleString("en-GB")}</span>{election.minimumAttendance > 0 && <span>Minimum {election.minimumAttendance} qualifying meetings</span>}{election.requireDuesCurrent && <span>Dues must be up to date</span>}</div>
        {election.status === "NOMINATIONS" && <div className="election-eligibility">{election.eligible ? <><ShieldCheck size={14}/> You meet the current eligibility rules.</> : <><ShieldCheck size={14}/> {election.eligibilityReason || "You are not eligible to nominate."}</>}</div>}
        {election.status === "NOMINATIONS" && !nominationsOpen && <p className="election-window-note">The nomination window is not currently open.</p>}
        {election.status === "OPEN" && !election.allowOnlineVoting && election.allowPhysicalVoting && <p className="election-window-note">This election is using supervised physical ballots. Contact the election officer to cast your paper ballot.</p>}
        <div className="election-offices">{election.offices.map(office => <section className="election-office" key={office.id}>
          <h4>{office.title}</h4>
          {office.candidates.length ? <div className="election-candidates">{office.candidates.map(candidate => <article key={candidate.id}><strong>{candidate.name}</strong>{candidate.manifesto && <p>{candidate.manifesto}</p>}</article>)}</div> : <p className="workspace-empty">No approved candidates are published for this office.</p>}
          {nominationsOpen && election.eligible && <div className="election-nomination">{office.myNomination ? <span className="election-nomination-status">Your nomination: {office.myNomination.status}</span> : <><textarea rows={2} maxLength={3000} value={manifestos[office.id] || ""} onChange={event => setManifestos(current => ({ ...current, [office.id]: event.target.value }))} placeholder="Optional candidate statement or manifesto"/><button disabled={busy === election.id + ":" + office.id} onClick={() => void nominate(election, office)}><Send size={14}/> {busy === election.id + ":" + office.id ? "Submitting…" : "Nominate yourself"}</button></>}</div>}
          {votingOpen && election.eligible && !election.hasVoted && <label className="election-vote-select">Your selection<select value={selections[election.id]?.[office.id] || ""} onChange={event => setSelections(current => ({ ...current, [election.id]: { ...(current[election.id] || {}), [office.id]: event.target.value } }))}><option value="">Abstain for this office</option>{office.candidates.map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}</select></label>}
        </section>)}</div>
        {votingOpen && election.eligible && !election.hasVoted && <button className="button button-dark election-submit" disabled={busy === election.id} onClick={() => void castBallot(election)}>{busy === election.id ? "Recording ballot…" : "Submit private ballot"} <CheckCircle2 size={15}/></button>}
        {election.hasVoted && <p className="election-voted"><CheckCircle2 size={15}/> Your participation has been recorded. Your selections are stored separately from your member record.</p>}
        {election.status === "CLOSED" && <Link className="underlined-link" href={"/elections/" + election.id + "/results"}>View certified results ↗</Link>}
      </article>;
    })}
  </section>;
}
