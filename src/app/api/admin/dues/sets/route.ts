import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/server/governance/permissions";

export async function GET(){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 try{
  await requirePermission({userId:session.user.id,permission:"dues.manage"});
  const sets=await prisma.graduatingSet.findMany({where:{isActive:true},orderBy:{graduationYear:"desc"},select:{id:true,graduationYear:true}});
  return NextResponse.json({sets});
 }catch(error){
  if(error instanceof Error&&error.message==="FORBIDDEN")return NextResponse.json({error:"You do not have permission to manage dues."},{status:403});
  return NextResponse.json({error:"Graduating sets could not be loaded."},{status:500});
 }
}
