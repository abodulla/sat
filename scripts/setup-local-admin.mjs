import {createHash,randomUUID} from "node:crypto";
import {readFile,writeFile,rename,unlink} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";

const hash=value=>createHash("sha256").update(value).digest("hex");
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const emailRegex=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function setupLocalAdmin({email,root=process.cwd(),environment=process.env}){
  if(environment.NODE_ENV==="production"||environment.VERCEL)
    throw new Error("This command must not run on a deployed/production server.");
  const normalized=String(email??"").trim().toLowerCase();
  if(!emailRegex.test(normalized)||normalized.length>180)
    throw new Error("Provide an existing local account email with --email=address.");
  const envPath=join(root,".env.local");
  let envText="";
  try{envText=await readFile(envPath,"utf8");}
  catch(error){if(error.code!=="ENOENT")throw error;}
  const envVals=new Map();
  for(const line of envText.split(/\r?\n/)){
    const match=line.match(/^\s*(?:export\s+)?([A-Z_][A-Z_0-9]*)\s*=\s*(.*?)\s*$/);
    if(match)envVals.set(match[1],match[2].replace(/^["']|["']$/g,""));
  }
  const active=name=>String(environment[name]??envVals.get(name)??"").trim();
  if(active("UPSTASH_REDIS_REST_URL")||active("UPSTASH_REDIS_REST_TOKEN")||
    active("BLOB_READ_WRITE_TOKEN")||active("BLOB_STORE_ID")||active("VERCEL_OIDC_TOKEN"))
    throw new Error("Cloud database detected; this command only configures file-backed local development.");
  const dir=resolve(root,".sat-studio-local");
  async function lookup(key){
    const file=join(dir,hash(key)+".json");
    let payload;
    try{payload=JSON.parse(await readFile(file,"utf8"));}
    catch(error){
      if(error.code==="ENOENT")return null;
      throw new Error("Local account record could not be read safely.");
    }
    return payload?.value??null;
  }
  const id=await lookup("email:"+hash(normalized));
  if(typeof id!=="string"||!uuid.test(id))
    throw new Error("No local account with this email. Use Sign up at localhost:3000 first.");
  const account=await lookup("user:"+id);
  if(account?.id!==id||account?.email!==normalized)
    throw new Error("Local account index verification failed. No admin change was made.");
  const previousAllowlist=active("SAT_ADMIN_ACCOUNT_IDS");
  const previousPrimary=active("SAT_PRIMARY_ADMIN_ACCOUNT_ID");
  if((previousAllowlist&&previousAllowlist.toLowerCase()!==id.toLowerCase())||
     (previousPrimary&&previousPrimary.toLowerCase()!==id.toLowerCase()))
    throw new Error("An administrator is already configured. Use that admin's dashboard to approve staff. No changes were made.");
  const names=["SAT_ADMIN_ACCOUNT_IDS","SAT_PRIMARY_ADMIN_ACCOUNT_ID"];
  const additions=names.filter(name=>!envVals.get(name));
  if(additions.length){
    // Fail closed if credentials are injected by system environment without a matching .env.local.
    if((environment.SAT_ADMIN_ACCOUNT_IDS&&environment.SAT_ADMIN_ACCOUNT_IDS.toLowerCase()!==id.toLowerCase())||
      (environment.SAT_PRIMARY_ADMIN_ACCOUNT_ID&&environment.SAT_PRIMARY_ADMIN_ACCOUNT_ID.toLowerCase()!==id.toLowerCase()))
      throw new Error("A different administrator is configured in the environment.");
    let next=envText.trimEnd()+(envText.trim()?"\n":"");
    for(const name of additions){
      const empty=new RegExp("(^|\\n)(\\s*"+name+"\\s*=\\s*)(?=\\n|$)");
      if(empty.test(next)) next=next.replace(empty,(_,leading,prefix)=>leading+prefix+id);
      else next+=name+"="+id+"\n";
    }
    if(!next.endsWith("\n"))next+="\n";
    const tmp=join(root,".env.local."+randomUUID()+".tmp");
    try{
      await writeFile(tmp,next,{mode:0o600,flag:"wx"});
      await rename(tmp,envPath);
    }finally{await unlink(tmp).catch(error=>{if(error.code!=="ENOENT")throw error;});}
  }
  return {id,changed:additions.length>0};
}

const invoked=process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url);
if(invoked){
  const index=process.argv.findIndex(value=>value==="--email");
  const inline=process.argv.find(value=>value.startsWith("--email="));
  const email=inline?.slice(8)??(index>=0?process.argv[index+1]:"");
  try{
    const {changed}=await setupLocalAdmin({email});
    process.stdout.write((changed?"Primary local administrator configured.":"Primary local administrator already configured.")+
      "\nRestart npm run dev, then sign out and sign back in to view the Admin dashboard.\n");
  }catch(error){
    process.stderr.write((error instanceof Error?error.message:"Local administrator setup failed.")+"\n");
    process.exitCode=1;
  }
}
