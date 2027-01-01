import { NextResponse } from "next/server";
import { verifyAdmin } from "@/lib/admin-auth";
export const dynamic = "force-dynamic";
export async function GET() {
 if(!await verifyAdmin()) return NextResponse.json({error:"Unauthorised"},{status:401});
 const url=process.env.SUPABASE_URL?.replace(/\/$/,""); const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key) return NextResponse.json({error:"Admin database access is not configured."},{status:503});
 const response=await fetch(`${url}/rest/v1/jbcs_admin_audit_log?select=id,actor_email,action,entity_type,entity_id,summary,details,created_at&order=created_at.desc&limit=100`,{headers:{apikey:key,Authorization:`Bearer ${key}`},cache:"no-store"});
 if(!response.ok) return NextResponse.json({error:"Activity log is not available. Apply the Control Centre settings and audit migration to the preview database first."},{status:503});
 const text=await response.text(); let events:unknown[]=[]; try{events=text?JSON.parse(text):[]}catch{return NextResponse.json({error:"Activity log returned invalid data."},{status:502});}
 return NextResponse.json({events});
}
