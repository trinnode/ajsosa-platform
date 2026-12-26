"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LoaderCircle, Trophy } from "lucide-react";

type Result = {
  election: { id: string; title: string; scopeType: string; startsAt: string; endsAt: string };
  turnout: { ballots: number; participants: number; onlineBallots: number; physicalBallots: number };
  results: { officeId: string; title: string; totalSelections: number; candidates: { candidateId: string; name: string; manifesto: string | null; votes: number }[]; winners: string[] }[];
};

export default function ElectionResults({ electionId }: { electionId: string }) {
  const [data, setData] = useState<Result | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch("/api/elections/" + electionId + "/results", { cache: "no-store" })
      .then(async response => { const result = await response.json(); if (!response.ok) throw new Error(result.error || "Election results are unavailable."); return result as Result; })
      .then(setData)
      .catch(reason => setError(reason instanceof Error ? reason.message : "Election results are unavailable."))
      .finally(() => setLoading(false));
  }, [electionId]);

  return <main className="simple-page election-results-page">
    <span className="eyebrow">AJSOSA ELECTION RESULTS</span>
    {loading ? <p><LoaderCircle className="spin-icon" size={18}/> Loading results…</p> : error ? <><h1>Results are <em>not available.</em></h1><p>{error}</p></> : data ? <>
      <h1>{data.election.title}</h1>
      <p>Voting has closed. Results are presented as aggregated counts. Individual ballots are not linked to member identities.</p>
      <div className="election-turnout"><strong>{data.turnout.ballots}</strong><span>anonymous ballots recorded</span><strong>{data.turnout.participants}</strong><span>eligible member participations</span><strong>{data.turnout.onlineBallots}</strong><span>online ballots</span><strong>{data.turnout.physicalBallots}</strong><span>physical ballots</span></div>
      {data.results.map(office => <section className="election-result-office" key={office.officeId}>
        <h2>{office.title}</h2>
        {office.candidates.map(candidate => <article key={candidate.candidateId} className={office.winners.includes(candidate.candidateId) ? "election-result-candidate winner" : "election-result-candidate"}>
          <div><strong>{candidate.name}</strong>{office.winners.includes(candidate.candidateId) && <span><Trophy size={13}/> {office.winners.length > 1 ? "Tied lead" : "Leading candidate"}</span>}{candidate.manifesto && <p>{candidate.manifesto}</p>}</div>
          <b>{candidate.votes} votes</b>
        </article>)}
        {office.candidates.length === 0 && <p>No approved candidates were recorded.</p>}
      </section>)}
    </> : null}
    <Link className="underlined-link" href="/portal">Return to member space ↗</Link>
  </main>;
}
