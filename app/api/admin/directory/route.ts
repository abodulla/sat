import {NextRequest} from "next/server";
import {loggedInAccount} from "@/lib/cloud";
import {listAdminAccounts} from "@/lib/server/account-directory";
import {fail,json} from "@/lib/http";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(req:NextRequest) {
  try{
    const user=await loggedInAccount();
    if(!user)return fail("Sign in required.",401);
    if(user.role!=="admin")return fail("Administrator access required.",403);
    const pageRaw=req.nextUrl.searchParams.get("page")??"0";
    if(!/^(0|[1-9]\d{0,3})$/.test(pageRaw))return fail("Invalid directory page.",400);
    const page=Number(pageRaw);
    return json(await listAdminAccounts(page,10));
  }catch{return fail("Account directory temporarily unavailable.",503);}
}
