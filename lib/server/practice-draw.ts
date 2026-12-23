import "server-only";
import {kvGet,kvSetNX} from "./storage";

export async function matchesDraw(userId:string,id:unknown,ids:string[],issue=false,kind:"mastery"|"offline"="mastery"){
  if(typeof id!=="string"||!/^[a-f0-9-]{36}$/i.test(id))return false;
  const key=kind+"-draw:"+userId+":"+id;
  if(issue && await kvSetNX(key,ids,90*86400))return true;
  const existing=await kvGet<string[]>(key);
  return !!existing && existing.length===ids.length && ids.every((value,i)=>value===existing[i]);
}
