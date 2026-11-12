import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdtemp,mkdir,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
const sha=(s:string)=>createHash("sha256").update(s).digest("hex");
const id="123e4567-e89b-42d3-a456-426614174000";
const command=resolve("scripts/setup-local-admin.mjs");
function launch(root:string,email:string,env:Record<string,string>={}){
  return spawnSync(process.execPath,[command,"--email="+email],{
    cwd:root,encoding:"utf8",env:{PATH:process.env.PATH??"",SystemRoot:process.env.SystemRoot??"",...env},
  });
}
test("bootstrap a registered primary admin in private local file-backed storage",async()=>{
 const root=await mkdtemp(join(tmpdir(),"sat-admin-bootstrap-"));
 try{
   const dir=join(root,".sat-studio-local");await mkdir(dir);
   const email="owner@example.test";
   await writeFile(join(dir,sha("email:"+sha(email))+".json"),JSON.stringify({value:id}));
   await writeFile(join(dir,sha("user:"+id)+".json"),JSON.stringify({value:{id,email,name:"Owner",role:"student"}}));
   const first=launch(root,email);
   assert.equal(first.status,0,first.stderr);
   assert.match(first.stdout,/Primary local administrator configured/);
   assert.equal(launch(root,email).status,0);
   const saved=await readFile(join(root,".env.local"),"utf8");
   assert.match(saved,/SAT_ADMIN_ACCOUNT_IDS=123e4567/);
   assert.match(saved,/SAT_PRIMARY_ADMIN_ACCOUNT_ID=123e4567/);
   assert.notEqual(launch(root,"missing@example.test").status,0);
   assert.notEqual(launch(root,email,{NODE_ENV:"production"}).status,0);
 }finally{await rm(root,{recursive:true,force:true});}
});
test("bootstrap refuses existing different admins and cloud database settings",async()=>{
 const root=await mkdtemp(join(tmpdir(),"sat-admin-safe-"));
 try{
   const dir=join(root,".sat-studio-local");await mkdir(dir);
   const email="owner@example.test";
   await writeFile(join(dir,sha("email:"+sha(email))+".json"),JSON.stringify({value:id}));
   await writeFile(join(dir,sha("user:"+id)+".json"),JSON.stringify({value:{id,email}}));
   await writeFile(join(root,".env.local"),"SAT_ADMIN_ACCOUNT_IDS=223e4567-e89b-42d3-a456-426614174000\n");
   const denied=launch(root,email);
   assert.notEqual(denied.status,0);
   assert.match(denied.stderr,/already configured/);
   assert.match(await readFile(join(root,".env.local"),"utf8"),/223e4567/);
   assert.notEqual(launch(root,email,{UPSTASH_REDIS_REST_URL:"https://example.invalid"}).status,0);
 }finally{await rm(root,{recursive:true,force:true});}
});
