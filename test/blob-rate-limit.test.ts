import test from "node:test";
import assert from "node:assert/strict";
import { BlobStore, type BlobOperations } from "../lib/server/storage/blob.ts";
import { BlobPreconditionFailedError } from "@vercel/blob";

type RecordBlob={text:string;etag:string};
function privateBlobFixture(){
  const records = new Map<string,RecordBlob>();
  let version=0;
  const url="https://private.example.test/fixture";
  const operations:BlobOperations={
    get:async(pathname,options)=>{
      assert.equal(options.access,"private");
      assert.equal(options.useCache,false);
      const record=records.get(pathname);
      if(!record)return null;
      const snapshot={...record};
      await Promise.resolve(); // Parallel readers may see one ETag.
      return {
        statusCode:200,stream:new Response(snapshot.text).body!,
        headers:new Headers(),
        blob:{
          url,downloadUrl:url,pathname,contentDisposition:"attachment",
          cacheControl:"private, no-store",uploadedAt:new Date(),
          etag:snapshot.etag,contentType:"application/json",
          size:snapshot.text.length,
        },
      };
    },
    put:async(pathname,body,options)=>{
      assert.equal(options.access,"private");
      assert.equal(options.addRandomSuffix,false);
      const current=records.get(pathname);
      if(options.allowOverwrite===false){
        if(current)
          throw Object.assign(new Error("Blob already exists"),{name:"BlobAlreadyExistsError"});
      } else if (!current || options.ifMatch!==current.etag){
        throw new BlobPreconditionFailedError();
      }
      const text=String(body);
      const etag="v"+ ++version;
      records.set(pathname,{text,etag});
      return {url,downloadUrl:url,pathname,contentType:"application/json",contentDisposition:"attachment",etag};
    },
    del:async pathname=>{
      for (const key of Array.isArray(pathname) ? pathname : [pathname])
        records.delete(key);
    },
  };
  return {store:new BlobStore(operations),other:new BlobStore(operations),
    records,keys:()=>[...records.keys()]};
}

test("Blob authentication counters include every simultaneous request",async()=>{
  const fixture=privateBlobFixture();
  const results=await Promise.all(Array.from({length:12},(_,i)=>
    (i%2?fixture.store:fixture.other).isRateLimited("auth-ip:hashed",4,900),
  ));
  assert.equal(results.filter(x=>!x).length,4,
    "Only the first four concurrent attempts may proceed.");
  assert.equal(results.filter(Boolean).length,8,
    "Every later attempt must be blocked.");
  assert.equal(fixture.keys().length,1,"Requests in a time bucket share a counter.");
  const stored=JSON.parse([...fixture.records.values()][0].text) as {
    value:{count:number};expiresAt:number;
  };
  assert.equal(stored.value.count,12,"There must be no lost increments.");
  assert.ok(stored.expiresAt>Date.now());
});

test("Blob rate limits expire into a new time bucket without deleting past records",async()=>{
  const fixture=privateBlobFixture();
  const oldNow=Date.now;
  try{
    Date.now=()=>1800000000000;
    assert.equal(await fixture.store.isRateLimited("register:ip",1,60),false);
    assert.equal(await fixture.store.isRateLimited("register:ip",1,60),true);
    Date.now=()=>1800000000000+61000;
    assert.equal(await fixture.other.isRateLimited("register:ip",1,60),false);
    assert.equal(fixture.keys().length,2,
      "New windows must use unique keys even when old private blobs remain.");
  }finally{Date.now=oldNow;}
});

test("Blob rate-limit storage rejects invalid configuration and fails closed",async()=>{
  const fixture=privateBlobFixture();
  await assert.rejects(()=>fixture.store.isRateLimited("login",0,10),/Invalid rate limit/);
  await assert.rejects(()=>fixture.store.isRateLimited("login",1,0),/Invalid rate limit/);
  await assert.rejects(()=>fixture.store.isRateLimited("login",1,1.5),/Invalid rate limit/);
  await assert.rejects(()=>fixture.store.isRateLimited("login",Number.MAX_SAFE_INTEGER+1,10),/Invalid rate limit/);
  const operations:BlobOperations={
    get:async()=>{throw new Error("Storage offline");},
    put:async()=>{throw new Error("Storage offline");},
    del:async()=>{throw new Error("Storage offline");},
  };
  const broken=new BlobStore(operations);
  await assert.rejects(()=>broken.isRateLimited("login",2,30),/Storage offline/);
});
