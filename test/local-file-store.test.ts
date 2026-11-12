import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm,readdir} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {LocalFileStore} from "../lib/server/storage/local-file.ts";

test("local accounts persist between server instances and reject duplicate registrations",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"sat-studio-local-"));
  try{
    const first=new LocalFileStore(dir),second=new LocalFileStore(dir);
    assert.equal(await first.setIfAbsent("email:hash","user-a"),true);
    assert.equal(await second.setIfAbsent("email:hash","user-b"),false);
    await first.set("user:user-a",{id:"user-a",passwordHash:"salt:hash"});
    assert.deepEqual(await second.get("user:user-a"),{id:"user-a",passwordHash:"salt:hash"});
    assert.equal(await second.get("user:missing"),null);
    const filenames=await readdir(dir);
    assert.ok(filenames.every(name=>!name.includes("user-a")&&!name.includes("email:")));
    assert.ok((await readFile(join(dir,filenames.find(name=>name.endsWith(".json"))!),"utf8")).includes("value"));
    await second.delete("user:user-a");
    assert.equal(await first.get("user:user-a"),null);
  }finally{await rm(dir,{recursive:true,force:true});}
});

test("local compare-and-set serializes concurrent writers and protects saved progress",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"sat-studio-local-"));
  try{
    const first=new LocalFileStore(dir),other=new LocalFileStore(dir);
    const initial={revision:1,scores:[1200]};
    await first.set("workspace:test",initial);
    const results=await Promise.all([
      first.compareAndSet("workspace:test",initial,{revision:2,scores:[1200,1300]}),
      other.compareAndSet("workspace:test",initial,{revision:2,scores:[1200,1400]}),
    ]);
    assert.equal(results.filter(Boolean).length,1);
    assert.equal((await first.get<{revision:number}>("workspace:test"))?.revision,2);
    assert.equal(await first.compareAndSet("workspace:missing",null,{}),false);
    await assert.rejects(()=>first.set("workspace:test",{},0),/positive integer/);
  }finally{await rm(dir,{recursive:true,force:true});}
});

test("local rate limits survive requests and work across store instances",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"sat-studio-local-"));
  try{
    const first=new LocalFileStore(dir),second=new LocalFileStore(dir);
    assert.equal(await first.isRateLimited("login:ip",2,60),false);
    assert.equal(await second.isRateLimited("login:ip",2,60),false);
    assert.equal(await first.isRateLimited("login:ip",2,60),true);
    assert.equal(await second.isRateLimited("login:other",2,60),false);
  }finally{await rm(dir,{recursive:true,force:true});}
});
