import { NextRequest, NextResponse } from "next/server";
import { verifyAdmin } from "@/lib/admin-auth";
export const dynamic = "force-dynamic";
const ALLOWED = ["platform_name", "support_email", "support_phone", "default_currency"] as const;
type SettingKey = typeof ALLOWED[number];
function config() { return { url: process.env.SUPABASE_URL?.replace(/\/$/, ""), key: process.env.SUPABASE_SERVICE_ROLE_KEY }; }
function headers(key: string, extra: Record<string,string> = {}) { return { apikey: key, Authorization: `Bearer ${key}`, ...extra }; }
async function read(res: Response) { const t = await res.text(); try { return t ? JSON.parse(t) : null; } catch { return null; } }
async function audit(url: string, key: string, action: string, summary: string, details: Record<string, unknown>) {
 const actor=process.env.JBCS_ADMIN_EMAIL?.trim().toLowerCase()||"super-admin";
 await fetch(`${url}/rest/v1/jbcs_admin_audit_log`,{method:"POST",headers:headers(key,{"Content-Type":"application/json",Prefer:"return=minimal"}),body:JSON.stringify({actor_email:actor,action,entity_type:"platform_setting",summary,details}),cache:"no-store"});
}
export async function GET() {
 if(!await verifyAdmin()) return NextResponse.json({error:"Unauthorised"},{status:401});
 const {url,key}=config(); if(!url||!key) return NextResponse.json({error:"Admin database access is not configured."},{status:503});
 const response=await fetch(`${url}/rest/v1/jbcs_platform_settings?select=setting_key,setting_value,updated_at&order=setting_key.asc`,{headers:headers(key),cache:"no-store"});
 if(!response.ok) return NextResponse.json({error:"System settings table is not available. Apply the Control Centre settings and audit migration to the preview database first."},{status:503});
 const rows=await read(response) as Array<{setting_key:SettingKey;setting_value:unknown;updated_at:string}>|null;
 const settings:Record<SettingKey,unknown>={platform_name:"Johden Business Consultancy Services",support_email:"",support_phone:"",default_currency:"UGX"};
 for(const row of rows||[]) if(ALLOWED.includes(row.setting_key)) settings[row.setting_key]=row.setting_value;
 return NextResponse.json({settings,updated_at:(rows||[]).reduce<string|null>((latest,row)=>!latest||row.updated_at>latest?row.updated_at:latest,null)});
}
export async function PATCH(request:NextRequest) {
 if(!await verifyAdmin()) return NextResponse.json({error:"Unauthorised"},{status:401});
 const {url,key}=config(); if(!url||!key) return NextResponse.json({error:"Admin database access is not configured."},{status:503});
 let body:Record<string,unknown>; try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request body."},{status:400});}
 const values:Record<string,string>={};
 for(const k of ALLOWED) {
  const v=body[k]; if(typeof v!=="string") return NextResponse.json({error:`A text value is required for ${k}.`},{status:400});
  const value=v.trim();
  if(k==="platform_name"&&(!value||value.length>120)) return NextResponse.json({error:"Platform name must contain 1–120 characters."},{status:400});
  if(k==="support_email"&&value&&(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)||value.length>254)) return NextResponse.json({error:"Enter a valid support email address."},{status:400});
  if(k==="support_phone"&&value.length>40) return NextResponse.json({error:"Support phone must be 40 characters or fewer."},{status:400});
  if(k==="default_currency"&&!["UGX","USD","KES","TZS","RWF","GBP","EUR"].includes(value.toUpperCase())) return NextResponse.json({error:"Choose a supported default currency."},{status:400});
  values[k]=k==="default_currency"?value.toUpperCase():value;
 }
 for(const k of ALLOWED) {
  const res=await fetch(`${url}/rest/v1/jbcs_platform_settings?on_conflict=setting_key`,{method:"POST",headers:headers(key,{"Content-Type":"application/json",Prefer:"resolution=merge-duplicates,return=minimal"}),body:JSON.stringify({setting_key:k,setting_value:JSON.stringify(values[k]),updated_at:new Date().toISOString()}),cache:"no-store"});
  if(!res.ok) return NextResponse.json({error:`Could not save ${k}. Confirm the settings migration is applied.`},{status:502});
 }
 await audit(url,key,"platform_settings.updated","Updated central platform settings",{keys:ALLOWED});
 return NextResponse.json({settings:values,saved:true});
}
