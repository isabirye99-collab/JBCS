import { NextResponse } from "next/server";
import { getClinicContext } from "@/lib/clinic-context";
export const dynamic="force-dynamic";
const h=(k:string)=>({apikey:k,Authorization:`Bearer ${k}`});
export async function GET(request:Request){
 const ctx=await getClinicContext();if("error"in ctx)return NextResponse.json({error:ctx.error},{status:ctx.status});
 const p=new URL(request.url).searchParams,from=p.get("from")||"",to=p.get("to")||"";
 const make=(table:string,select:string,dateColumn:string,order:string,limit="2000")=>{
  const u=new URL(`${ctx.url}/rest/v1/${table}`);u.searchParams.set("workspace_id",`eq.${ctx.workspaceId}`);u.searchParams.set("select",select);u.searchParams.set("order",order);u.searchParams.set("limit",limit);
  if(dateColumn && /^\d{4}-\d{2}-\d{2}$/.test(from)){
   const isTimestamp=dateColumn==="created_at"||dateColumn==="receipt_date";
   u.searchParams.set(dateColumn,`gte.${isTimestamp?from+"T00:00:00+03:00":from}`);
  }
  if(dateColumn && /^\d{4}-\d{2}-\d{2}$/.test(to)){
   const isTimestamp=dateColumn==="created_at"||dateColumn==="receipt_date";
   if(isTimestamp){const d=new Date(to+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+1);const next=d.toISOString().slice(0,10);u.searchParams.set("and",`(${dateColumn}.lt.${next}T00:00:00+03:00)`);}
   else u.searchParams.set("and",`(${dateColumn}.lte.${to})`);
  }
  return fetch(u,{headers:h(ctx.serviceKey),cache:"no-store"});
 };
 const specs=[
  make("clinic_pharmacy_items","id,item_name,unit,quantity_on_hand,unit_price,cost_price,currency,is_active","","item_name.asc","1000"),
  make("clinic_pharmacy_transactions","id,item_id,patient_id,transaction_type,quantity,unit_price,currency,cost_price_snapshot,payment_method,payment_status,created_at,clinic_pharmacy_items(item_name,unit)","created_at","created_at.desc"),
  make("clinic_expenses","id,expense_date,category,description,amount,currency,payment_method,reference","expense_date","expense_date.desc"),
  make("clinic_charges","id,charge_date,description,quantity,unit_price,currency,status,created_at","charge_date","charge_date.desc"),
  make("clinic_receipts","id,receipt_date,amount,currency,payment_method,receipt_number,charge_id","receipt_date","receipt_date.desc")
 ];
 const rs=await Promise.all(specs);const bad=rs.findIndex(x=>!x.ok);
 if(bad>=0){console.error("Clinic financial report query failed",bad,rs[bad].status);return NextResponse.json({error:"Financial report data could not be loaded. Verify the clinic reporting migration and permissions."},{status:502});}
 const [items,transactions,expenses,charges,receipts]=await Promise.all(rs.map(x=>x.json()));
 return NextResponse.json({items,transactions,expenses,charges,receipts,filters:{from:from||null,to:to||null},generatedAt:new Date().toISOString()},{headers:{"Cache-Control":"no-store"}});
}