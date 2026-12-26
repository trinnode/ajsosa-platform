import ElectionResults from "@/components/elections/election-results";

export default async function ElectionResultsPage({ params }: { params: Promise<{ electionId: string }> }) {
  const { electionId } = await params;
  return <ElectionResults electionId={electionId} />;
}
