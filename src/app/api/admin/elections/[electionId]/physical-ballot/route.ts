import { headers } from "next/headers";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/redis";
import { requirePermission } from "@/server/governance/permissions";
import { checkElectionEligibility } from "@/server/elections/eligibility";

const schema=z.object({
 membershipNumber:z.string().trim().min(4).max(40),
 votes:z.array(z.object({officeId:z.string().min(1),candidateId:z.string().min(1).nullable()})).min(1).max(20),
});

export async function POST(request:Request,context:{params:Promise<{electionId:string}>}){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 const parsed=schema.safeParse(await request.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:"Enter a valid membership number and one selection for each office."},{status:400});
 const {electionId}=await context.params;
 const election=await prisma.election.findUnique({where:{id:electionId},select:{id:true,status:true,scopeType:true,graduatingSetId:true,allowPhysicalVoting:true,startsAt:true,endsAt:true}});
 if(!election)return NextResponse.json({error:"Election not found."},{status:404});
 if(!election.allowPhysicalVoting)return NextResponse.json({error:"Physical ballot intake is disabled for this election."},{status:409});
 try{await requirePermission({userId:session.user.id,permission:"elections.manage",scopeType:election.scopeType,scopeId:election.graduatingSetId});}
 catch{return NextResponse.json({error:"You do not have permission to record physical ballots for this election."},{status:403});}
 const actorMember=await prisma.memberProfile.findUnique({where:{userId:session.user.id},select:{id:true}});
 if(actorMember){
  const conflict=await prisma.electionCandidate.findFirst({where:{memberId:actorMember.id,status:{in:["PENDING","APPROVED"]},office:{electionId}},select:{id:true}});
  if(conflict)return NextResponse.json({error:"Candidates cannot record physical ballots in the election in which they are standing."},{status:403});
 }
 try{
  const allowed=await enforceRateLimit({key:"election:physical-ballot:"+session.user.id+":"+electionId,limit:300,windowSeconds:3600});
  if(!allowed)return NextResponse.json({error:"Physical ballot entry limit reached for this officer."},{status:429});
 }catch{return NextResponse.json({error:"Election protection is temporarily unavailable."},{status:503});}

 const member=await prisma.memberProfile.findUnique({where:{membershipNumber:parsed.data.membershipNumber},select:{id:true}});
 if(!member)return NextResponse.json({error:"No member was found with that membership number."},{status:404});
 if(actorMember&&actorMember.id===member.id)return NextResponse.json({error:"An election officer cannot record their own physical ballot. Ask another authorised officer to supervise it."},{status:403});
 try{
  const result=await prisma.$transaction(async tx=>{
   const current=await tx.election.findUnique({where:{id:electionId},include:{offices:{select:{id:true,title:true}}}});
   if(!current)throw new Error("ELECTION_NOT_FOUND");
   if(!current.allowPhysicalVoting)throw new Error("PHYSICAL_VOTING_DISABLED");
   const currentActorMember=await tx.memberProfile.findUnique({where:{userId:session.user.id},select:{id:true}});
   if(currentActorMember){
    if(currentActorMember.id===member.id)throw new Error("OFFICER_CANNOT_VOTE_SELF");
    const candidateConflict=await tx.electionCandidate.findFirst({where:{memberId:currentActorMember.id,status:{in:["PENDING","APPROVED"]},office:{electionId}},select:{id:true}});
    if(candidateConflict)throw new Error("OFFICER_CANDIDATE_CONFLICT");
   }
   const now=new Date();
   if(current.status!=="OPEN"||now<current.startsAt||now>=current.endsAt)throw new Error("VOTING_NOT_OPEN");
   const eligibility=await checkElectionEligibility(tx,current,member.id);
   if(!eligibility.eligible)throw new Error("NOT_ELIGIBLE:"+eligibility.reason);
   if(new Set(parsed.data.votes.map(item=>item.officeId)).size!==parsed.data.votes.length)throw new Error("DUPLICATE_OFFICE_SELECTION");
   const officeIds=new Set(current.offices.map(office=>office.id));
   if(parsed.data.votes.length!==current.offices.length||parsed.data.votes.some(item=>!officeIds.has(item.officeId)))throw new Error("BALLOT_MUST_COVER_EVERY_OFFICE");
   const candidateIds=parsed.data.votes.flatMap(item=>item.candidateId?[item.candidateId]:[]);
   const candidates=candidateIds.length?await tx.electionCandidate.findMany({
    where:{id:{in:candidateIds},status:"APPROVED",officeId:{in:current.offices.map(office=>office.id)}},
    select:{id:true,officeId:true},
   }):[];
   const candidateMap=new Map(candidates.map(candidate=>[candidate.id,candidate.officeId]));
   for(const vote of parsed.data.votes)if(vote.candidateId&&candidateMap.get(vote.candidateId)!==vote.officeId)throw new Error("CANDIDATE_NOT_APPROVED_FOR_OFFICE");

   await tx.electionParticipation.create({data:{electionId,memberId:member.id}});
   const ballot=await tx.electionBallot.create({
    data:{electionId,source:"PHYSICAL",votes:{create:parsed.data.votes.map(vote=>({officeId:vote.officeId,candidateId:vote.candidateId}))}},
    select:{id:true,castAt:true},
   });
   await tx.auditLog.create({data:{
    actorId:session.user.id,action:"ELECTION_PHYSICAL_BALLOT_RECORDED",entityType:"ElectionBallot",entityId:ballot.id,
    metadata:{electionId,source:"PHYSICAL",officeCount:parsed.data.votes.length},
   }});
   return {receipt:ballot.id,castAt:ballot.castAt};
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
  return NextResponse.json({success:true,ballot:result},{status:201});
 }catch(error){
  const code=error instanceof Error?error.message:"PHYSICAL_BALLOT_FAILED";
  if(code==="ELECTION_NOT_FOUND")return NextResponse.json({error:"Election not found."},{status:404});
  if(code==="OFFICER_CANNOT_VOTE_SELF")return NextResponse.json({error:"An election officer cannot record their own physical ballot."},{status:403});
  if(code==="OFFICER_CANDIDATE_CONFLICT")return NextResponse.json({error:"Candidates cannot record physical ballots in the election in which they are standing."},{status:403});
  if(code==="PHYSICAL_VOTING_DISABLED")return NextResponse.json({error:"Physical ballot intake is disabled for this election."},{status:409});
  if(code==="VOTING_NOT_OPEN")return NextResponse.json({error:"Voting is not currently open for this election."},{status:409});
  if(code.startsWith("NOT_ELIGIBLE:"))return NextResponse.json({error:code.slice("NOT_ELIGIBLE:".length)},{status:403});
  if(code==="DUPLICATE_OFFICE_SELECTION"||code==="BALLOT_MUST_COVER_EVERY_OFFICE"||code==="CANDIDATE_NOT_APPROVED_FOR_OFFICE")return NextResponse.json({error:"The physical ballot selections are invalid."},{status:400});
  if(error instanceof Prisma.PrismaClientKnownRequestError&&(error.code==="P2002"||error.code==="P2034"))return NextResponse.json({error:"A ballot has already been recorded for this member, or another ballot was submitted concurrently."},{status:409});
  return NextResponse.json({error:"The physical ballot could not be recorded."},{status:500});
 }
}
