import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyCredential, type JsonValue } from "@/server/credentials/signing";

function escapeXml(value: string) {
  return value.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&apos;");
}

export async function GET(_request:Request,context:{params:Promise<{publicId:string}>}) {
  const {publicId}=await context.params;
  const credential=await prisma.credential.findUnique({
    where:{publicId},
    include:{member:{include:{user:true,graduatingSet:true}},attendance:{include:{meeting:true}}},
  });
  if(!credential||credential.revokedAt)return NextResponse.json({error:"Credential unavailable."},{status:404});
  let valid=false;
  try{valid=verifyCredential(credential.payload as JsonValue,credential.signature,credential.signingKeyId);}catch{valid=false;}
  if(!valid)return NextResponse.json({error:"Credential signature invalid."},{status:404});

  const payload=credential.payload as {
    subject?: { fullName?: string; membershipNumber?: string; graduationYear?: number };
    attendance?: { reference?: string; meetingTitle?: string; meetingDate?: string; credentialTitle?: string; credentialSubtitle?: string; credentialTheme?: string };
  };
  const isAttendance=credential.type==="ATTENDANCE"&&credential.attendance;
  const claimsValid=Boolean(
    payload.subject?.fullName &&
    payload.subject.membershipNumber &&
    typeof payload.subject.graduationYear==="number" &&
    (!isAttendance || (payload.attendance?.reference===credential.attendance?.id && payload.attendance?.meetingTitle && payload.attendance?.meetingDate)),
  );
  if(!claimsValid||(credential.type==="MEMBERSHIP"&&credential.member.status!=="ACTIVE")) {
    return NextResponse.json({error:"Credential is not currently valid."},{status:404});
  }
  const themes:Record<string,{start:string;middle:string;end:string;accent:string}>={
    AUBERGINE:{start:"#21172e",middle:"#3b294e",end:"#17263b",accent:"#d9c18f"},
    NAVY:{start:"#101c32",middle:"#203b5c",end:"#111d35",accent:"#b9d0e5"},
    FOREST:{start:"#142d27",middle:"#285044",end:"#152b29",accent:"#d7c69a"},
    VIOLET:{start:"#24143b",middle:"#49326b",end:"#1d2445",accent:"#d7c0ef"},
  };
  const theme=themes[payload.attendance?.credentialTheme||"AUBERGINE"]||themes.AUBERGINE;
  const heading=isAttendance?escapeXml(payload.attendance?.credentialTitle||"ATTENDANCE RECOGNITION"):"AJSOSA MEMBERSHIP";
  const subtitle=isAttendance?escapeXml(payload.attendance?.credentialSubtitle||credential.attendance!.meeting.title):"OFFICIAL MEMBER CREDENTIAL";
  const date=isAttendance?new Date(payload.attendance!.meetingDate!):credential.issuedAt;
  if(Number.isNaN(date.getTime()))return NextResponse.json({error:"Credential date is invalid."},{status:404});
  const memberName=escapeXml(payload.subject!.fullName!);
  const membershipNumber=escapeXml(payload.subject!.membershipNumber!);
  const serial=escapeXml(credential.publicId);
  const title=escapeXml(subtitle);
  const dateLabel=date.toLocaleDateString("en-GB",{day:"2-digit",month:"long",year:"numeric"});
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="750" viewBox="0 0 1200 750" role="img" aria-labelledby="title desc"><title id="title">${heading} for ${memberName}</title><desc id="desc">A verifiable AJSOSA digital credential.</desc><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${theme.start}"/><stop offset=".58" stop-color="${theme.middle}"/><stop offset="1" stop-color="${theme.end}"/></linearGradient><linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f0dfb8"/><stop offset="1" stop-color="#a98654"/></linearGradient><pattern id="lines" width="18" height="18" patternUnits="userSpaceOnUse"><path d="M0 18L18 0" stroke="#ffffff" stroke-opacity=".035" stroke-width="1"/></pattern></defs><rect width="1200" height="750" rx="28" fill="url(#bg)"/><rect x="24" y="24" width="1152" height="702" rx="18" fill="none" stroke="url(#gold)" stroke-opacity=".8" stroke-width="2"/><rect x="24" y="24" width="1152" height="702" rx="18" fill="url(#lines)"/><circle cx="1050" cy="150" r="170" fill="none" stroke="#d7bd8a" stroke-opacity=".18" stroke-width="2"/><circle cx="1050" cy="150" r="210" fill="none" stroke="#d7bd8a" stroke-opacity=".1" stroke-width="2"/><circle cx="1050" cy="150" r="250" fill="none" stroke="#d7bd8a" stroke-opacity=".07" stroke-width="2"/><text x="82" y="105" fill="#f6eee2" font-family="Georgia,serif" font-size="52" letter-spacing="4">AJSOSA</text><text x="84" y="142" fill="#d8c8e1" font-family="Arial,sans-serif" font-size="15" letter-spacing="5">OLD STUDENTS ASSOCIATION · KAFANCHAN</text><path d="M82 184H1118" stroke="#d7bd8a" stroke-opacity=".5"/><circle cx="600" cy="310" r="58" fill="none" stroke="url(#gold)" stroke-width="2"/><text x="600" y="329" fill="#e6d3a6" font-family="Georgia,serif" font-size="66" text-anchor="middle">A</text><text x="600" y="415" fill="${theme.accent}" font-family="Arial,sans-serif" font-size="18" letter-spacing="6" text-anchor="middle">${heading}</text><text x="600" y="485" fill="#fffaf1" font-family="Georgia,serif" font-size="48" text-anchor="middle">${memberName}</text><text x="600" y="535" fill="#d8c8e1" font-family="Arial,sans-serif" font-size="21" text-anchor="middle">${title}</text><path d="M82 590H1118" stroke="#d7bd8a" stroke-opacity=".4"/><text x="84" y="635" fill="#cbbbd5" font-family="Arial,sans-serif" font-size="13" letter-spacing="3">MEMBERSHIP ID</text><text x="84" y="672" fill="#fffaf1" font-family="monospace" font-size="22">${membershipNumber}</text><text x="600" y="635" fill="#cbbbd5" font-family="Arial,sans-serif" font-size="13" letter-spacing="3">ISSUED</text><text x="600" y="672" fill="#fffaf1" font-family="Arial,sans-serif" font-size="20">${dateLabel}</text><text x="1115" y="695" fill="#d9c18f" font-family="monospace" font-size="11" text-anchor="end">${serial}</text></svg>`;
  return new Response(svg,{headers:{"Content-Type":"image/svg+xml; charset=utf-8","Content-Disposition":'inline; filename="ajsosa-credential.svg"',"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
