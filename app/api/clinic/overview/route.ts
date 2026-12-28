import { NextResponse } from "next/server";
import { getClinicContext } from "@/lib/clinic-context";
export const dynamic="force-dynamic";
async function exactCount(ctx:{url:string;serviceKey:string;workspaceId:string},table:string,filters:Record<string,string>={}){
 const url=new URL(`${ctx.url}/rest/v1/${table}`);url.searchParams.set("workspace_id",`eq.${ctx.workspaceId}`);url.searchParams.set("select","id");url.searchParams.set("limit","1");
 for(const [k,v] of Object.entries(filters))url.searchParams.set(k,v);
 const r=await fetch(url,{headers:{apikey:ctx.serviceKey,Authorization:`Bearer ${ctx.serviceKey}`,Prefer:"count=exact",Range:"0-0"},cache:"no-store"});
 if(!r.ok)throw new Error("Clinic overview data could not be loaded.");
 const range=r.headers.get("content-range")||"";const total=range.split("/").pop();return total&&total!=="*"?Number(total):0;
}
export async function GET(){
 const ctx=await getClinicContext();if("error"in ctx)return NextResponse.json({error:ctx.error},{status:ctx.status});
 try{
  const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Kampala",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
  const part=(type:string)=>parts.find(p=>p.type===type)?.value||"";
  const today=`${part("year")}-${part("month")}-${part("day")}`;
  const tomorrow=new Date(Date.parse(today+"T00:00:00Z")+86400000).toISOString().slice(0,10);
  const start=new Date(today+"T00:00:00+03:00").toISOString(),end=new Date(tomorrow+"T00:00:00+03:00").toISOString();
  const [patients,appointmentsToday,awaitingConsultation,openCharges]=await Promise.all([
   exactCount(ctx,"patients"),
   exactCount(ctx,"clinic_appointments",{appointment_at:`gte.${start}",and:`(appointment_at.lt.${end})`}),
   exactCount(ctx,"clinic_appointments",{appointment_at:`gte.${start}",status:"eq.checked_in",and:`(appointment_at.lt.${end})`}),
   exactCount(ctx,"clinic_charges",{status:"in.(unpaid,part_paid)"})
  ]);
  return NextResponse.json({metrics:{patients,appointmentsToday,awaitingConsultation,openCharges},workspace:ctx.workspaceName},{headers:{"Cache-Control":"no-store"}});
 }catch(e){console.error("Clinic overview failed",e);return NextResponse.json({error:"Overview metrics are temporarily unavailable. Check clinic schema and permissions."},{status:502});}
}