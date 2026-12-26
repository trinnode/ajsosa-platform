import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic="force-dynamic";

export async function GET(){
 const fields=await prisma.registrationField.findMany({
  where:{isActive:true},
  orderBy:{sortOrder:"asc"},
  select:{id:true,label:true,key:true,type:true,required:true,helpText:true,options:true,sortOrder:true},
 });
 return NextResponse.json({fields});
}
