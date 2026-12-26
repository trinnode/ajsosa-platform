import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { MembershipStatus, PaymentStatus } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/server/governance/permissions";

export const dynamic="force-dynamic";
export const runtime="nodejs";

export async function GET(request:NextRequest){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 try{
  await requirePermission({userId:session.user.id,permission:"reports.export"});
  const params=request.nextUrl.searchParams;
  const type=params.get("type")||"members";
  const setId=params.get("setId")||undefined;
  const requestedStatus=params.get("status")||undefined;
  const memberStatus=requestedStatus&&["PENDING","ACTIVE","SUSPENDED","RESIGNED","DECEASED"].includes(requestedStatus)?requestedStatus as MembershipStatus:undefined;
  const paymentStatus=requestedStatus&&["PENDING","UNDER_REVIEW","VERIFIED","REJECTED","FAILED","REFUNDED"].includes(requestedStatus)?requestedStatus as PaymentStatus:"VERIFIED";
  const from=params.get("from")?new Date(params.get("from")!):undefined;
  const to=params.get("to")?new Date(params.get("to")!):undefined;
  if((from&&Number.isNaN(from.getTime()))||(to&&Number.isNaN(to.getTime())))return NextResponse.json({error:"Provide valid report date filters."},{status:400});
  if(from&&to&&from>to)return NextResponse.json({error:"The report start date must be before its end date."},{status:400});
  if(!["members","attendance","payments"].includes(type))return NextResponse.json({error:"Choose members, attendance or payments."},{status:400});
  if(requestedStatus&&type==="members"&&!["PENDING","ACTIVE","SUSPENDED","RESIGNED","DECEASED"].includes(requestedStatus))return NextResponse.json({error:"Choose a valid membership status."},{status:400});
  if(requestedStatus&&type==="payments"&&!["PENDING","UNDER_REVIEW","VERIFIED","REJECTED","FAILED","REFUNDED"].includes(requestedStatus))return NextResponse.json({error:"Choose a valid payment status."},{status:400});
  const workbook=new ExcelJS.Workbook();
  workbook.creator="AJSOSA";
  workbook.created=new Date();
  workbook.subject="AJSOSA association report";
  workbook.title="AJSOSA "+type+" report";
  const sheet=workbook.addWorksheet(type.slice(0,31).toUpperCase());
  sheet.views=[{state:"frozen",ySplit:1}];
  sheet.getRow(1).font={bold:true,color:{argb:"FFFFFFFF"}};
  sheet.getRow(1).fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF38264A"}};

  if(type==="members"){
   sheet.columns=[
    {header:"Full name",key:"name",width:30},{header:"Email",key:"email",width:32},{header:"Phone",key:"phone",width:18},
    {header:"Membership ID",key:"membership",width:26},{header:"Graduation year",key:"year",width:16},{header:"Status",key:"status",width:16},
    {header:"Registered",key:"registered",width:22},{header:"Verified payments (NGN)",key:"payments",width:24},
    {header:"Attendance records",key:"attendance",width:20},{header:"Association offices",key:"positions",width:32},
   ];
   const members=await prisma.memberProfile.findMany({
    where:{...(setId?{graduatingSetId:setId}:{}),...(memberStatus?{status:memberStatus}:{}),...(from||to?{createdAt:{...(from?{gte:from}:{}),...(to?{lte:to}:{})}}:{})},
    take:10000,orderBy:{createdAt:"desc"},
    include:{user:{select:{name:true,email:true,positionAssignments:{where:{revokedAt:null},include:{position:{select:{name:true}}}}}},graduatingSet:{select:{graduationYear:true}},payments:{where:{status:"VERIFIED"},select:{amountMinor:true}},attendance:{select:{id:true}}},
   });
   for(const member of members){
    const total=member.payments.reduce((sum,item)=>sum+item.amountMinor,0n);
    sheet.addRow({name:member.user.name,email:member.user.email,phone:member.phone||"",membership:member.membershipNumber||"",year:member.graduatingSet.graduationYear,status:member.status,registered:member.createdAt.toISOString(),payments:Number(total)/100,attendance:member.attendance.length,positions:member.user.positionAssignments.map(item=>item.position.name).join(", ")});
   }
  }else if(type==="attendance"){
   sheet.columns=[
    {header:"Member",key:"member",width:30},{header:"Membership ID",key:"membership",width:26},{header:"Graduation year",key:"year",width:16},
    {header:"Meeting",key:"meeting",width:36},{header:"Scope",key:"scope",width:18},{header:"Meeting date",key:"meetingDate",width:22},
    {header:"Checked in",key:"checkedIn",width:22},{header:"Status",key:"status",width:16},{header:"Method",key:"method",width:22},
   ];
   const records=await prisma.attendanceRecord.findMany({
    where:{...(setId?{member:{graduatingSetId:setId}}:{}),...(from||to?{checkedInAt:{...(from?{gte:from}:{}),...(to?{lte:to}:{})}}:{})},
    take:10000,orderBy:{checkedInAt:"desc"},
    include:{member:{include:{user:{select:{name:true}},graduatingSet:{select:{graduationYear:true}}}},meeting:{select:{title:true,scope:true,startsAt:true}}},
   });
   for(const record of records)sheet.addRow({member:record.member.user.name,membership:record.member.membershipNumber||"",year:record.member.graduatingSet.graduationYear,meeting:record.meeting.title,scope:record.meeting.scope,meetingDate:record.meeting.startsAt.toISOString(),checkedIn:record.checkedInAt.toISOString(),status:record.status,method:record.verificationMethod});
  }else if(type==="payments"){
   sheet.columns=[
    {header:"Member",key:"member",width:30},{header:"Membership ID",key:"membership",width:26},{header:"Graduation year",key:"year",width:16},
    {header:"Category",key:"category",width:24},{header:"Amount (NGN)",key:"amount",width:18},{header:"Currency",key:"currency",width:12},
    {header:"Method",key:"method",width:18},{header:"Status",key:"status",width:16},{header:"Submitted",key:"submitted",width:22},{header:"Verified",key:"verified",width:22},
   ];
   const records=await prisma.payment.findMany({
    where:{status:paymentStatus,...(setId?{member:{graduatingSetId:setId}}:{}),...(from||to?{submittedAt:{...(from?{gte:from}:{}),...(to?{lte:to}:{})}}:{})},
    take:10000,orderBy:{submittedAt:"desc"},
    include:{member:{include:{user:{select:{name:true}},graduatingSet:{select:{graduationYear:true}}}}},
   });
   for(const record of records)sheet.addRow({member:record.member.user.name,membership:record.member.membershipNumber||"",year:record.member.graduatingSet.graduationYear,category:record.category,amount:Number(record.amountMinor)/100,currency:record.currency,method:record.method,status:record.status,submitted:record.submittedAt.toISOString(),verified:record.verifiedAt?.toISOString()||""});
  }else{
   return NextResponse.json({error:"Choose members, attendance or payments."},{status:400});
  }

  sheet.autoFilter={from:{row:1,column:1},to:{row:1,column:sheet.columnCount}};
  sheet.eachRow((row,rowNumber)=>{
   if(rowNumber>1)row.alignment={vertical:"middle"};
   row.height=rowNumber===1?28:21;
  });
  await prisma.auditLog.create({
   data:{
    actorId:session.user.id,
    action:"ASSOCIATION_REPORT_EXPORTED",
    entityType:"Report",
    metadata:{type,setId:setId??null,status:requestedStatus??null,from:from?.toISOString()??null,to:to?.toISOString()??null,rowCount:sheet.rowCount},
   },
  });
  const buffer=await workbook.xlsx.writeBuffer();
  const filename="ajsosa-"+type+"-"+new Date().toISOString().slice(0,10)+".xlsx";
  return new NextResponse(Buffer.from(buffer),{
   headers:{
    "Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition":'attachment; filename="'+filename+'"',
    "Cache-Control":"private, no-store",
   },
  });
 }catch(error){
  if(error instanceof Error&&error.message==="FORBIDDEN")return NextResponse.json({error:"You do not have permission to export association reports."},{status:403});
  return NextResponse.json({error:"The requested report could not be generated."},{status:500});
 }
}
