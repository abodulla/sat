import { catalogExclusions } from "@/lib/server/catalog-review";
import { loggedInAccount } from "@/lib/cloud";
import { fail,json } from "@/lib/http";
import { publicSatForm } from "@/lib/domain/published-sat-forms";
import { listPublishedSatForms,sectionPairs } from "@/lib/server/published-sat-forms";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(){
  const user=await loggedInAccount();
  if(!user)return fail("Sign in to view SAT forms.",401);
  if(user.role!=="student")return fail("Student access required.",403);
  try {
    const holds=await catalogExclusions();
    const available=(form:{id:string})=>!holds.has("exam:"+form.id);
    return json({forms:listPublishedSatForms().filter(available),sections:sectionPairs().filter(available).map(publicSatForm)});
  }catch{return fail("SAT forms are temporarily unavailable.",503);}
}
