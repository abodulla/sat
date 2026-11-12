import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdtemp,mkdir,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {setupLocalAdmin} from "../scripts/setup-local-admin.mjs";
const sha=s=>createHash("sha256").update(s).digest("hex");
const id="123e4567-e89b-42d3-a456-426614174000";
test("a local machine owner can provision ONE existing registered primary admin",async()=>{
 const root=await mkdtemp(join(tmpdir(),"sat-admin-bootstrap-"));
 try{
   const dir=join(root,".sat-studio-local");await mkdir(dir);
   const email="owner@example.test";
   await writeFile(join(dir,sha("email:"+sha(email))+".json"),JSON.stringify({value:id}));
   await writeFile(join(dir,sha("user:"+id)+".json"),JSON.stringify({value:{id,email,name:"Owner",role:"student"}}));
   assert.equal((await setupLocalAdmin({email,root,environment:{}})).changed,true);
   assert.equal((await setupLocalAdmin({email,root,environment:{}})).changed,false);
   const saved=await readFile(join(root,".env.local"),"utf8");
   assert.match(saved,/SAT_ADMIN_ACCOUNT_IDS=123e4567/);
   assert.match(saved,/SAT_PRIMARY_ADMIN_ACCOUNT_ID=123e4567/);
   await assert.rejects(()=>setupLocalAdmin({email:"not-registered@example.test",root,environment:{}}),/No local account/);
   await assert.rejects(()=>setupLocalAdmin({email,root,environment:{NODE_ENV:"production"}}),/production/);
 }finally{await rm(root,{recursive:true,force:true});}
});
test("setup never clobbers an existing admin or touches a cloud database",async()=>{
 const root=await mkdtemp(join(tmpdir(),"sat-admin-safe-"));
 try{
   const dir=join(root,".sat-studio-local");await mkdir(dir);
   const email="owner@example.test";
   await writeFile(join(dir,sha("email:"+sha(email))+".json"),JSON.stringify({value:id}));
   await writeFile(join(dir,sha("user:"+id)+".json"),JSON.stringify({value:{id,email}}));
   await writeFile(join(root,".env.local"),"SAT_ADMIN_ACCOUNT_IDS=223e4567-e89b-42d3-a456-426614174000\n");
   await assert.rejects(()=>setupLocalAdmin({email,root,environment:{}}),/already configured/);
   assert.match(await readFile(join(root,".env.local"),"utf8"),/223e4567/);
   await assert.rejects(()=>setupLocalAdmin({email,root,environment:{UPSTASH_REDIS_REST_URL:"https:\/\/example.invalid"}}),/Cloud database/);
 }finally{await rm(root,{recursive:true,force:true});}
});
