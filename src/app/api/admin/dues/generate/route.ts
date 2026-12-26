import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/server/governance/permissions";

const schema=z.object({
 category:z.string().trim().min(2).max(60),
 periodLabel:z.string().trim().min(2).max(60),
 amountMinor:z.number().int().positive().max(1_000_000_000_000),
 dueAt:z.string().datetime().optional(),
 scope:z.enum(["ASSOCIATION","SET"]),
 graduatingSetId:z.string().optional(),
}).superRefine((value,ctx)=>{
 if(value.scope==="SET"&&!value.graduatingSetId)ctx.addIssue({code:"custom",path:["graduatingSetId"],message:"Select a graduating set."});
});

export async function POST(request:Request){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 const parsed=schema.safeParse(await request.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:parsed.error.issues[0]?.message||"Check the dues details."},{status:400});
 const data=parsed.data;
 try{
  await requirePermission({
   userId:session.user.id,
   permission:"dues.manage",
   scopeType:data.scope,
   scopeId:data.graduatingSetId??null,
  });
  const members=await prisma.memberProfile.findMany({
   where:{status:data.category.trim().toUpperCase()==="REGISTRATION"?{in:["PENDING","ACTIVE"]}:"ACTIVE",...(data.scope==="SET"?{graduatingSetId:data.graduatingSetId}:{})},
   select:{id:true},
  });
  if(members.length===0)return NextResponse.json({error:"There are no eligible member records in this scope."},{status:400});
  const created=await prisma.$transaction(async tx=>{
   const result=await tx.duesObligation.createMany({
    data:members.map(member=>({
     memberId:member.id,
     category:data.category.toUpperCase().replaceAll(" ","_"),
     periodLabel:data.periodLabel,
     amountMinor:BigInt(data.amountMinor),
     currency:"NGN",
     dueAt:data.dueAt?new Date(data.dueAt):null,
    })),
    skipDuplicates:true,
   });
   await tx.auditLog.create({
    data:{
     actorId:session.user.id,
     action:"DUES_OBLIGATIONS_GENERATED",
     entityType:"DuesObligation",
     metadata:{scope:data.scope,graduatingSetId:data.graduatingSetId??null,category:data.category,periodLabel:data.periodLabel,amountMinor:String(data.amountMinor),createdCount:result.count},
    },
   });
   return result.count;
  });
  return NextResponse.json({success:true,createdCount:created,eligibleMembers:members.length},{status:201});
 }catch(error){
  if(error instanceof Error&&error.message==="FORBIDDEN")return NextResponse.json({error:"You do not have permission to generate dues."},{status:403});
  return NextResponse.json({error:"Dues obligations could not be generated."},{status:500});
 }
}
