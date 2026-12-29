import { NextResponse } from "next/server";
import { getClinicContext } from "@/lib/clinic-context";
export const dynamic = "force-dynamic";
const clean=(v:unknown,n:number)=>typeof v==="string"?v.trim().slice(0,n):"";
const currencies=["UGX","USD","KES","TZS","EUR","GBP"];
const methods=["cash","mobile_money","bank_transfer","card","other"];
function headers(ctx:{serviceKey:string}){return {apikey:ctx.serviceKey,Authorization:`Bearer ${ctx.serviceKey}`,"Content-Type":"application/json",Prefer:"return=representation"};}
export async function GET(request:Request){
 const ctx=await getClinicContext();if("error"in ctx)return NextResponse.json({error:ctx.error},{status:ctx.status});
 const p=new URL(request.url).searchParams,from=clean(p.get("from"),10),to=clean(p.get("to"),10);
 const url=new URL(`${ctx.url}/rest/v1/clinic_expenses`);url.searchParams.set("workspace_id",`eq.${ctx.workspaceId}`);url.searchParams.set("select","id,expense_date,category,description,amount,currency,payment_method,reference,notes,recorded_by,created_at");url.searchParams.set("order","expense_date.desc,created_at.desc");url.searchParams.set("limit","1000");
 if(/^\d{4}-\d{2}-\d{2}$/.test(from))url.searchParams.set("expense_date",`gte.${from}`);
 if(/^\d{4}-\d{2}-\d{2}$/.test(to))url.searchParams.set("and",`(expense_date.lte.${to})`);
 const r=await fetch(url,{headers:headers(ctx),cache:"no-store"});if(!r.ok)return NextResponse.json({error:"Could not load clinic expenditures."},{status:502});
 return NextResponse.json({expenses:await r.json()},{headers:{"Cache-Control":"no-store"}});
}
export async function POST(request:Request){
 const ctx=await getClinicContext();if("error"in ctx)return NextResponse.json({error:ctx.error},{status:ctx.status});
 if(!["owner","admin","finance"].includes(ctx.role))return NextResponse.json({error:"Only clinic owners, administrators or finance staff can record expenditures."},{status:403});
 let b:Record<string,unknown>;try{const v=await request.json();if(!v||typeof v!=="object"||Array.isArray(v))throw Error();b=v;}catch{return NextResponse.json({error:"Submit valid expenditure details."},{status:400});}
 const category=clean(b.category,80),description=clean(b.description,240),amount=Number(b.amount),currency=clean(b.currency,3).toUpperCase()||"UGX",payment_method=clean(b.payment_method,30)||"cash",expense_date=clean(b.expense_date,10)||new Date().toISOString().slice(0,10),reference=clean(b.reference,120),notes=clean(b.notes,1000);
 if(!category||!description)return NextResponse.json({error:"Enter a category and description."},{status:400});
 if(!Number.isFinite(amount)||amount<=0||amount>1e12)return NextResponse.json({error:"Enter an expenditure amount greater than zero."},{status:400});
 if(!currencies.includes(currency)||!methods.includes(payment_method))return NextResponse.json({error:"Choose a supported currency and payment method."},{status:400});
 if(!/^\d{4}-\d{2}-\d{2}$/.test(expense_date))return NextResponse.json({error:"Enter a valid expense date."},{status:400});
 const r=await fetch(`${ctx.url}/rest/v1/clinic_expenses`,{method:"POST",headers:headers(ctx),cache:"no-store",body:JSON.stringify({workspace_id:ctx.workspaceId,expense_date,category,description,amount,currency,payment_method,reference:reference||null,notes:notes||null,recorded_by:ctx.session.user.id})});
 if(!r.ok){console.error("Clinic expense insert failed",r.status,(await r.text().catch(()=>"")).slice(0,300));return NextResponse.json({error:"Could not save expenditure. Please refresh and try again."},{status:502});}
 return NextResponse.json({expense:(await r.json())[0]},{status:201});
}