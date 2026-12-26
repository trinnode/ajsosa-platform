"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, LoaderCircle, Plus, RefreshCw, Send, X } from "lucide-react";
import { toast } from "sonner";

type Candidate = { id: string; memberId: string; name: string; manifesto: string | null; status: string };
type Election = {
  id: string; title: string; description: string | null; scopeType: string; graduatingYear: number | null;
  status: string; nominationStartsAt: string | null; nominationEndsAt: string | null; startsAt: string; endsAt: string;
  minimumAttendance: number; requireDuesCurrent: boolean; allowOnlineVoting: boolean; allowPhysicalVoting: boolean; turnout: number;
  offices: { id: string; title: string; candidates: Candidate[] }[];
};
type SetOption = { id: string; graduationYear: number };

function dateValue(value: string) { return value ? new Date(value).toISOString() : undefined; }

export default function ElectionManagement() {
  const [elections, setElections] = useState<Election[]>([]);
  const [sets, setSets] = useState<SetOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [scopeType, setScopeType] = useState("ASSOCIATION");
  const [graduatingSetId, setGraduatingSetId] = useState("");
  const [nominationStartsAt, setNominationStartsAt] = useState("");
  const [nominationEndsAt, setNominationEndsAt] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [minimumAttendance, setMinimumAttendance] = useState("0");
  const [requireDuesCurrent, setRequireDuesCurrent] = useState(false);
  const [allowOnlineVoting, setAllowOnlineVoting] = useState(true);
  const [allowPhysicalVoting, setAllowPhysicalVoting] = useState(false);
  const [officeTitles, setOfficeTitles] = useState("President\nVice President\nSecretary\nTreasurer");
  const [physicalMembers, setPhysicalMembers] = useState<Record<string, string>>({});
  const [physicalSelections, setPhysicalSelections] = useState<Record<string, Record<string, string>>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/elections", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Election records could not be loaded.");
      setElections(result.elections);
      setSets(result.sets);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Election records could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("create");
    setError("");
    try {
      const offices = officeTitles.split("\n").map(value => value.trim()).filter(Boolean);
      const response = await fetch("/api/admin/elections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title, description: description || undefined, scopeType,
          graduatingSetId: scopeType === "SET" ? graduatingSetId : undefined,
          nominationStartsAt: dateValue(nominationStartsAt), nominationEndsAt: dateValue(nominationEndsAt),
          startsAt: dateValue(startsAt), endsAt: dateValue(endsAt),
          minimumAttendance: Number(minimumAttendance), requireDuesCurrent, allowOnlineVoting, allowPhysicalVoting,
          offices: offices.map(officeTitle => ({ title: officeTitle })),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Election could not be created.");
      toast.success("Election created", { description: title });
      setTitle(""); setDescription(""); setGraduatingSetId(""); setNominationStartsAt(""); setNominationEndsAt(""); setStartsAt(""); setEndsAt("");
      await load();
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Election could not be created.";
      setError(message);
      toast.error("Election not created", { description: message });
    } finally {
      setBusy("");
    }
  }

  async function transition(election: Election, action: "OPEN_NOMINATIONS" | "OPEN_VOTING" | "CLOSE" | "CANCEL") {
    setBusy(election.id);
    try {
      const response = await fetch("/api/admin/elections/" + election.id + "/status", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Election status could not be updated.");
      toast.success("Election " + result.election.status.toLowerCase());
      await load();
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Election status could not be updated.";
      setError(message);
      toast.error("Election unchanged", { description: message });
    } finally {
      setBusy("");
    }
  }

  async function recordPhysical(event: FormEvent<HTMLFormElement>, election: Election) {
    event.preventDefault();
    setBusy("physical:" + election.id);
    try {
      const response = await fetch("/api/admin/elections/" + election.id + "/physical-ballot", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ membershipNumber: physicalMembers[election.id], votes: election.offices.map(office => ({ officeId: office.id, candidateId: physicalSelections[election.id]?.[office.id] || null })) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Physical ballot could not be recorded.");
      toast.success("Physical ballot recorded", { description: "Receipt " + result.ballot.receipt });
      setPhysicalMembers(current => ({ ...current, [election.id]: "" }));
      await load();
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Physical ballot could not be recorded.";
      setError(message);
      toast.error("Physical ballot not recorded", { description: message });
    } finally { setBusy(""); }
  }

  async function review(candidate: Candidate, decision: "APPROVE" | "REJECT") {
    setBusy(candidate.id);
    try {
      const response = await fetch("/api/admin/elections/candidates/" + candidate.id + "/decision", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Candidate decision could not be recorded.");
      toast.success("Candidate " + result.candidate.status.toLowerCase(), { description: candidate.name });
      await load();
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Candidate decision failed.";
      setError(message);
      toast.error("Candidate unchanged", { description: message });
    } finally {
      setBusy("");
    }
  }

  return <section className="election-management">
    <div className="member-management-heading"><div><span className="workspace-kicker">ELECTION COMMISSION</span><h2>Set the rules before the vote.</h2><p>Configure offices, eligibility, nominations, voting windows and candidate review.</p></div><span className="member-result-count">{elections.length} ELECTIONS</span></div>
    <section className="finance-panel">
      <span className="workspace-kicker">CREATE ELECTION</span><h3>Prepare an election.</h3>
      <form className="finance-form election-create-form" onSubmit={create}>
        <label>Election title<input required minLength={5} maxLength={160} value={title} onChange={event => setTitle(event.target.value)} placeholder="AJSOSA Executive Election 2027"/></label>
        <label>Scope<select value={scopeType} onChange={event => setScopeType(event.target.value)}><option value="ASSOCIATION">Association wide</option><option value="SET">Graduating set</option></select></label>
        {scopeType === "SET" && <label>Graduating set<select required value={graduatingSetId} onChange={event => setGraduatingSetId(event.target.value)}><option value="">Choose a set</option>{sets.map(set => <option key={set.id} value={set.id}>Set {set.graduationYear}</option>)}</select></label>}
        <label>Description<textarea rows={2} maxLength={3000} value={description} onChange={event => setDescription(event.target.value)} placeholder="Purpose and election notes"/></label>
        <label>Nomination opens<input type="datetime-local" value={nominationStartsAt} onChange={event => setNominationStartsAt(event.target.value)}/></label>
        <label>Nomination closes<input type="datetime-local" value={nominationEndsAt} onChange={event => setNominationEndsAt(event.target.value)}/></label>
        <label>Voting starts<input required type="datetime-local" value={startsAt} onChange={event => setStartsAt(event.target.value)}/></label>
        <label>Voting ends<input required type="datetime-local" value={endsAt} onChange={event => setEndsAt(event.target.value)}/></label>
        <label>Minimum qualifying meetings<input type="number" min="0" max="1000" value={minimumAttendance} onChange={event => setMinimumAttendance(event.target.value)}/></label>
        <label>Election offices<textarea required rows={5} value={officeTitles} onChange={event => setOfficeTitles(event.target.value)} placeholder="One office per line"/></label>
        <label className="election-dues-toggle"><input type="checkbox" checked={requireDuesCurrent} onChange={event => setRequireDuesCurrent(event.target.checked)}/> Require all dues to be settled</label>
        <div className="election-voting-methods"><span>Voting methods</span><label><input type="checkbox" checked={allowOnlineVoting} onChange={event => setAllowOnlineVoting(event.target.checked)}/> Online member voting</label><label><input type="checkbox" checked={allowPhysicalVoting} onChange={event => setAllowPhysicalVoting(event.target.checked)}/> Supervised physical ballots</label></div>
        <button className="button button-dark" disabled={busy === "create"}><Plus size={15}/>{busy === "create" ? "Creating election…" : "Create election draft"}</button>
      </form>
    </section>
    {error && <p className="auth-error" role="alert">{error}</p>}
    {loading ? <p className="workspace-empty"><LoaderCircle className="spin-icon" size={17}/> Loading elections…</p> : elections.length === 0 ? <p className="workspace-empty">No elections have been created.</p> : elections.map(election => <article className="election-admin-card" key={election.id}>
      <div className="election-card-head"><div><span className="workspace-kicker">{election.scopeType === "SET" ? "SET " + election.graduatingYear : "ASSOCIATION WIDE"}</span><h3>{election.title}</h3></div><span className={"announcement-status " + election.status.toLowerCase()}>{election.status}</span></div>
      <div className="election-admin-meta"><span>Voting {new Date(election.startsAt).toLocaleString("en-GB")} to {new Date(election.endsAt).toLocaleString("en-GB")}</span><span>{election.turnout} participants</span><span>{election.offices.length} offices</span></div>
      {election.offices.map(office => <section className="election-admin-office" key={office.id}>
        <h4>{office.title}</h4>
        {office.candidates.length === 0 ? <small>No nominations yet.</small> : office.candidates.map(candidate => <div className="election-admin-candidate" key={candidate.id}>
          <div><strong>{candidate.name}</strong><span>{candidate.status}</span>{candidate.manifesto && <p>{candidate.manifesto}</p>}</div>
          {candidate.status === "PENDING" && election.status !== "OPEN" && election.status !== "CLOSED" && election.status !== "CANCELLED" && <div><button disabled={busy === candidate.id} onClick={() => void review(candidate, "APPROVE")} title="Approve candidate"><Check size={14}/> Approve</button><button disabled={busy === candidate.id} onClick={() => void review(candidate, "REJECT")} title="Reject candidate"><X size={14}/> Reject</button></div>}
        </div>)}
      </section>)}
      {election.status === "OPEN" && election.allowPhysicalVoting && <form className="physical-ballot-form" onSubmit={event => void recordPhysical(event, election)}><div><span className="workspace-kicker">PAPER BALLOT INTAKE</span><h4>Record a physical vote.</h4><p>Verify the member’s identity separately. The member reference is not stored with the ballot.</p></div><label>Membership number<input required value={physicalMembers[election.id] || ""} onChange={event => setPhysicalMembers(current => ({ ...current, [election.id]: event.target.value.toUpperCase() }))} placeholder="AJSOSA-2026-000001"/></label>{election.offices.map(office => <label key={office.id}>{office.title}<select value={physicalSelections[election.id]?.[office.id] || ""} onChange={event => setPhysicalSelections(current => ({ ...current, [election.id]: { ...(current[election.id] || {}), [office.id]: event.target.value } }))}><option value="">Abstain for this office</option>{office.candidates.filter(candidate => candidate.status === "APPROVED").map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}</select></label>)}<button className="button button-dark" disabled={busy === "physical:" + election.id}>{busy === "physical:" + election.id ? "Recording…" : "Record paper ballot"}</button></form>}
      <div className="election-admin-actions">
        {election.status === "DRAFT" && <button disabled={busy === election.id} onClick={() => void transition(election, "OPEN_NOMINATIONS")}><Send size={14}/> Open nominations</button>}
        {election.status === "NOMINATIONS" && <button disabled={busy === election.id} onClick={() => void transition(election, "OPEN_VOTING")}><Check size={14}/> Open voting</button>}
        {election.status === "OPEN" && <button disabled={busy === election.id} onClick={() => void transition(election, "CLOSE")}><Check size={14}/> Close voting</button>}
        {["DRAFT", "NOMINATIONS", "OPEN"].includes(election.status) && <button disabled={busy === election.id} onClick={() => void transition(election, "CANCEL")}><X size={14}/> Cancel election</button>}
        {election.status === "CLOSED" && <Link href={"/elections/" + election.id + "/results"}>View results ↗</Link>}
      </div>
    </article>)}
  </section>;
}
