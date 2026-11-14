import {createHash,randomUUID} from "node:crypto";
import {mkdir,open,readFile,rename,stat,unlink,writeFile} from "node:fs/promises";
import {resolve,join} from "node:path";
import type {KeyValueStore} from "./types.ts";

type LocalRecord<T>={value:T;expiresAt?:number};
const sleep=(ms:number)=>new Promise<void>(done=>setTimeout(done,ms));

/** Durable local-development store; never selected in production.
 * Each logical key uses a SHA-256 filename, private permissions and
 * an exclusive filesystem lock so separate Next.js workers serialize writes.
 */
export class LocalFileStore implements KeyValueStore {
  private readonly directory:string;
  constructor(directory=resolve(process.cwd(),".sat-studio-local")) {
    this.directory=directory;
  }
  private filename(key:string){
    if(typeof key!=="string"||key.length===0||key.length>512)
      throw new TypeError("Invalid storage key.");
    return join(this.directory,createHash("sha256").update(key).digest("hex")+".json");
  }
  private async ensureDirectory(){
    await mkdir(this.directory,{recursive:true,mode:0o700});
  }
  private async read<T>(file:string):Promise<LocalRecord<T>|null>{
    try{
      const record=JSON.parse(await readFile(file,"utf8")) as LocalRecord<T>;
      if(!record||typeof record!=="object"||!("value" in record))
        throw new Error("Local account record is invalid.");
      if(record.expiresAt!==undefined&&record.expiresAt<=Date.now())return null;
      return record;
    }catch(e){
      if((e as NodeJS.ErrnoException).code==="ENOENT")return null;
      throw e; // Corrupt records must never silently reset private user data.
    }
  }
  private expiry(ttl?:number){
    if(ttl===undefined)return undefined;
    if(!Number.isInteger(ttl)||ttl<1)
      throw new TypeError("Storage expiry must be a positive integer.");
    return Date.now()+ttl*1000;
  }
  private async write<T>(file:string,value:T,ttl?:number){
    const json=JSON.stringify({value,...(ttl===undefined?{}:{expiresAt:this.expiry(ttl)})});
    if(json===undefined)throw new TypeError("Storage values must be serializable.");
    const temp=join(this.directory,"."+randomUUID()+".tmp");
    try{
      await writeFile(temp,json,{flag:"wx",mode:0o600});
      await rename(temp,file); // replace atomically after writing the whole record
    }finally{
      await unlink(temp).catch(e=>{if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;});
    }
  }
  private async locked<T>(key:string,operation:(file:string)=>Promise<T>):Promise<T>{
    await this.ensureDirectory();
    const file=this.filename(key),lockPath=file+".lock";
    let handle:Awaited<ReturnType<typeof open>>|null=null;
    for(let attempt=0;attempt<200;attempt++){
      try{handle=await open(lockPath,"wx",0o600);break;}
      catch(e){
        if((e as NodeJS.ErrnoException).code!=="EEXIST")throw e;
        // Reclaim a lock left by an unexpectedly terminated dev server.
        try{
          if(Date.now()-(await stat(lockPath)).mtimeMs>30000)
            await unlink(lockPath);
        }catch(err){if((err as NodeJS.ErrnoException).code!=="ENOENT")throw err;}
        await sleep(15+(attempt%5)*5);
      }
    }
    if(!handle)throw new Error("Local database is busy. Retry the request.");
    try{return await operation(file);}
    finally{
      await handle.close();
      await unlink(lockPath).catch(e=>{if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;});
    }
  }
  async get<T>(key:string):Promise<T|null>{
    await this.ensureDirectory();
    return (await this.read<T>(this.filename(key)))?.value??null;
  }
  async set(key:string,value:unknown,ttl?:number):Promise<void>{
    this.expiry(ttl);
    await this.locked(key,async file=>{await this.write(file,value,ttl);});
  }
  async setIfAbsent(key:string,value:unknown,ttl?:number):Promise<boolean>{
    this.expiry(ttl);
    return this.locked(key,async file=>{
      if(await this.read(file))return false;
      await this.write(file,value,ttl);return true;
    });
  }
  async compareAndSet(key:string,expected:unknown,value:unknown,ttl?:number):Promise<boolean>{
    this.expiry(ttl);
    const old=JSON.stringify(expected),replacement=JSON.stringify(value);
    if(old===undefined||replacement===undefined)throw new TypeError("Storage values must be JSON serializable.");
    return this.locked(key,async file=>{
      const existing=await this.read(file);
      if(!existing||JSON.stringify(existing.value)!==old)return false;
      await this.write(file,value,ttl);return true;
    });
  }
  async delete(key:string):Promise<void>{
    await this.locked(key,async file=>{
      await unlink(file).catch(e=>{if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;});
    });
  }
  async isRateLimited(key:string,max:number,windowSeconds:number):Promise<boolean>{
    this.expiry(windowSeconds);
    return this.locked("throttle:"+key,async file=>{
      const old=await this.read<{count:number}>(file);
      const count=(old?.value.count??0)+1;
      // Preserve the original window, like Redis INCR+EXPIRE on the first request.
      const expiresAt=old?.expiresAt??(Date.now()+windowSeconds*1000);
      const temp=join(this.directory,"."+randomUUID()+".tmp");
      try{
        await writeFile(temp,JSON.stringify({value:{count},expiresAt}),{flag:"wx",mode:0o600});
        await rename(temp,file);
      }finally{await unlink(temp).catch(e=>{if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;});}
      return count>max;
    });
  }
}
