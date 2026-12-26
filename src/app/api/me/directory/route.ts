import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const querySchema=z.object({q:z.string().trim().max(80).optional(),graduationYear:z.coerce.number().int().min(1950).max(2100).optional()});

export const dynamic="force-dynamic";

export async function GET(request:Request){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 const member=await prisma.memberProfile.findUnique({where:{userId:session.user.id},select:{id:true,status:true}});
 if(!member||member.status!=="ACTIVE")return NextResponse.json({error:"An active membership is required to use the alumni directory."},{status:403});
 const parsed=querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
 if(!parsed.success)return NextResponse.json({error:"Invalid directory filters."},{status:400});
 const members=await prisma.memberProfile.findMany({
  where:{
   status:"ACTIVE",directoryVisible:true,
   ...(parsed.data.graduationYear?{graduatingSet:{graduationYear:parsed.data.graduationYear}}:{}),
   ...(parsed.data.q?{user:{name:{contains:parsed.data.q,mode:"insensitive"}}}:{}),
  },
  orderBy:[{graduatingSet:{graduationYear:"desc"}},{user:{name:"asc"}}],
  take:100,
  include:{
   user:{select:{name:true,email:true}},
   graduatingSet:{select:{graduationYear:true,name:true}},
  },
 });
 return NextResponse.json({members:members.map(item=>({
  id:item.id,name:item.user.name,graduationYear:item.graduatingSet.graduationYear,
  setName:item.graduatingSet.name,
  email:item.directoryEmailVisible?item.user.email:null,
  phone:item.directoryPhoneVisible?item.phone:null,
 }))});
}
