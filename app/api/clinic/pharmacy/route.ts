import { NextResponse } from "next/server";
import { getClinicContext } from "@/lib/clinic-context";
export const dynamic="force-dynamic";
const clean=(v:unknown,n:number)=>typeof v==="string"?v.trim().slice(0,n):"";
const uuid=(v:string)=>/^[0-9a-f-]{36}$/i.test(v);
const currencies=["UGX","USD","KES","TZS","EUR","GBP"];
const headers=(k:string)=>({apikey:k,Authorization:`Bearer ${k}`,"Content-Type":"application/json",Prefer:"return=representation"});
export async function GET(request:Request){
 const ctx=await getClinicContext();if("error"in ctx)return NextResponse.json({error:ctx.error},{status:ctx.status});
 const q=clean(new URL(request.url).searchParams.get("q"),80).replace(/[^\p{L}\p{N} _-]/gu," ");
 const url=new URL(`${ctx.url}/rest/v1/clinic_pharmacy_items`);url.searchParams.set("workspace_id",`eq.${ctx.workspaceId}`);url.searchParams.set("is_active","eq.true");url.searchParams.set("select","id,item_name,sku,batch_number,expiry_date,unit,quantity_on_hand,reorder_level,unit_price,cost_price,currency,is_active,updated_at");url.searchParams.set("order","item_name.asc");url.searchParams.set("limit","500");if(q)url.searchParams.set("or",`(item_name.ilike.*${q}*,sku.ilike.*${q}*,batch_number.ilike.*${q}*)`);
 const [ir,tr]=await Promise.all([fetch(url,{headers:headers(ctx.serviceKey),cache:"no-store"}),fetch(`${ctx.url}/rest/v1/clinic_pharmacy_transactions?workspace_id=eq.${ctx.workspaceId}&select=id,item_id,patient_id,transaction_type,quantity,unit_price,currency,cost_price_snapshot,payment_method,payment_status,reference,notes,created_at,clinic_pharmacy_items(item_name,unit),patients(full_name,patient_number)&order=created_at.desc&limit=100`,{headers:headers(ctx.serviceKey),cache:"no-store"})]);
 if(!ir.ok||!tr.ok)return NextResponse.json({error:"Could not load pharmacy data. Confirm the staged clinic migration has been approved and applied."},{status:502});
 return NextResponse.json({items:await ir.json(),transactions:await tr.json()},{headers:{"Cache-Control":"no-store"}});
}
export async function POST(request:Request){
 const ctx=await getClinicContext();if("error"in ctx)return NextResponse.json({error:ctx.error},{status:ctx.status});
 let b:Record<string,unknown>;try{const v=await request.json();if(!v||typeof v!=="object"||Array.isArray(v))throw Error();b=v;}catch{return NextResponse.json({error:"Submit valid pharmacy details."},{status:400});}
 if (!["owner", "admin", "inventory", "staff", "clinician"].includes(ctx.role)) return NextResponse.json({error:"Your clinic role does not allow pharmacy stock or dispensing changes."},{status:403});
 const h=headers(ctx.serviceKey),action=clean(b.action,20);
 if(action==="create"){
  const item_name=clean(b.item_name,160),sku=clean(b.sku,80),batch_number=clean(b.batch_number,80),unit=clean(b.unit,30)||"unit",expiry_date=clean(b.expiry_date,10),quantity=Number(b.opening_quantity??0),reorder_level=Number(b.reorder_level??0),unit_price=Number(b.unit_price??0),cost_price=Number(b.cost_price??0),currency=clean(b.currency,3).toUpperCase()||"UGX";
  if(item_name.length<2)return NextResponse.json({error:"Enter the medicine or item name."},{status:400});
  if(![quantity,reorder_level,unit_price,cost_price].every(Number.isFinite)||quantity<0||reorder_level<0||unit_price<0||cost_price<0||!currencies.includes(currency))return NextResponse.json({error:"Check quantity, reorder level, price and currency."},{status:400});
  if(expiry_date&&!/^\d{4}-\d{2}-\d{2}$/.test(expiry_date))return NextResponse.json({error:"Enter a valid expiry date."},{status:400});
  const r=await fetch(`${ctx.url}/rest/v1/clinic_pharmacy_items`,{method:"POST",headers:h,cache:"no-store",body:JSON.stringify({workspace_id:ctx.workspaceId,item_name,sku:sku||null,batch_number:batch_number||null,expiry_date:expiry_date||null,unit,quantity_on_hand:0,reorder_level,unit_price,cost_price,currency,created_by:ctx.session.user.id})});
  if(!r.ok){const detail=await r.text().catch(()=>"");console.error("Clinic item create failed",r.status,detail.slice(0,200));return NextResponse.json({error:"Could not create item. Check whether the SKU already exists."},{status:502});}
  const rows=await r.json(),item=rows?.[0];if(!item)return NextResponse.json({error:"Item could not be confirmed."},{status:502});
  if(quantity>0){const sr=await fetch(`${ctx.url}/rest/v1/rpc/clinic_record_stock_in`,{method:"POST",headers:h,cache:"no-store",body:JSON.stringify({p_workspace_id:ctx.workspaceId,p_item_id:item.id,p_quantity:quantity,p_reference:"Opening stock",p_notes:"Opening stock entered at item creation",p_actor_id:ctx.session.user.id})});if(!sr.ok)return NextResponse.json({error:"Item was created but opening stock was not confirmed. Refresh the list before retrying."},{status:502});}
  return NextResponse.json({item},{status:201});
 }
 if(action==="update_prices"){
  if(!["owner","admin","inventory"].includes(ctx.role))return NextResponse.json({error:"Your clinic role cannot edit medicine prices."},{status:403});
  const item_id=clean(b.item_id,50),unit_price=Number(b.unit_price),cost_price=Number(b.cost_price),currency=clean(b.currency,3).toUpperCase()||"UGX";
  if(!uuid(item_id)||![unit_price,cost_price].every(Number.isFinite)||unit_price<0||cost_price<0||!currencies.includes(currency))return NextResponse.json({error:"Enter valid cost price, selling price and currency."},{status:400});
  const r=await fetch(`${ctx.url}/rest/v1/clinic_pharmacy_items?id=eq.${item_id}&workspace_id=eq.${ctx.workspaceId}`,{method:"PATCH",headers:h,cache:"no-store",body:JSON.stringify({unit_price,cost_price,currency,updated_at:new Date().toISOString()})});
  if(!r.ok)return NextResponse.json({error:"Could not update medicine prices."},{status:502});
  const rows=await r.json();if(!rows?.length)return NextResponse.json({error:"Medicine not found in this clinic workspace."},{status:404});
  return NextResponse.json({item:rows[0]});
 }
 if(action==="stock_in"||action==="dispense"){
  const item_id=clean(b.item_id,50),quantity=Number(b.quantity);if(!uuid(item_id)||!Number.isFinite(quantity)||quantity<=0)return NextResponse.json({error:"Select an item and enter a positive quantity."},{status:400});
  const isDispense=action==="dispense",patient_id=clean(b.patient_id,50),payment_method=clean(b.payment_method,30)||"cash",payment_status=clean(b.payment_status,20)||"paid";if(isDispense&&patient_id&&!uuid(patient_id))return NextResponse.json({error:"Select a valid patient or choose walk-in sale."},{status:400});
  const fn=isDispense?"clinic_dispense_medication":"clinic_record_stock_in";
  if(isDispense&&(!["cash","mobile_money","bank_transfer","card","other"].includes(payment_method)||!["paid","unpaid"].includes(payment_status)))return NextResponse.json({error:"Choose a valid payment method and status."},{status:400});
  // Keep this statement on a real source line; do not insert an escaped newline sequence here.
  const args=isDispense?{p_workspace_id:ctx.workspaceId,p_item_id:item_id,p_patient_id:patient_id||null,p_quantity:quantity,p_reference:clean(b.reference,120)||null,p_notes:[patient_id?clean(b.notes,1000):"Walk-in sale",clean(b.notes,1000)].filter(Boolean).join(" · ").slice(0,1000)||null,p_actor_id:ctx.session.user.id,p_payment_method:payment_method,p_payment_status:payment_status}:{p_workspace_id:ctx.workspaceId,p_item_id:item_id,p_quantity:quantity,p_reference:clean(b.reference,120)||null,p_notes:clean(b.notes,1000)||null,p_actor_id:ctx.session.user.id};
  const r=await fetch(`${ctx.url}/rest/v1/rpc/${fn}`,{method:"POST",headers:h,cache:"no-store",body:JSON.stringify(args)});const data=await r.json().catch(()=>null);
  if(!r.ok){const m=typeof data?.message==="string"?data.message:"";return NextResponse.json({error:m.startsWith("Medicine is unavailable")||m.startsWith("Patient not found")?m:"Stock transaction failed. Refresh and verify the item and quantity before retrying."},{status:400});}
  return NextResponse.json(isDispense?{transaction:data}:{item:data});
 }
 return NextResponse.json({error:"Unknown pharmacy action."},{status:400});
}