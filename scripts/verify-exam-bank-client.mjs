/**
 * After `next build`, fail if hidden exam-bank source text appears inside
 * downloadable browser JavaScript. Server-side compiled files are excluded.
 * A set of independent explanation fingerprints protects old and new banks.
 */
import assert from "node:assert/strict";
import { readdir,readFile } from "node:fs/promises";
import { join,resolve } from "node:path";

const root=resolve(".next/static");
async function scripts(dir){
  const entries=await readdir(dir,{withFileTypes:true});
  const nested=await Promise.all(entries.map(async entry=>{
    const path=join(dir,entry.name);
    return entry.isDirectory()?scripts(path):entry.isFile()&&path.endsWith(".js")?[path]:[];
  }));
  return nested.flat();
}
const fingerprints=[
  "The rise in attendance is a result of the longer hours.",
  "Slope is change in y divided by change in x: 4/2 = 2.",
  "The verb 'decided' replaces the unnecessary phrase 'made a decision'.",
  "Subtract 3 to get 7x = 28, then divide by 7.",
  "25 kWh at 10:00 is the largest of the three values.",
  "The researchers intentionally change only the daily water volume.",
  "The paragraph describes several ways rainwater collection reduces demand",
];
const assets=await scripts(root);
assert.ok(assets.length>0,"No browser JavaScript generated; run next build first.");
const content=await Promise.all(assets.map(path=>readFile(path,"utf8")));
for(const phrase of fingerprints){
  for(let index=0;index<content.length;index++){
    assert.ok(!content[index].includes(phrase),
      "Private answer explanation leaked into browser asset: "+assets[index]);
  }
}
console.log("PASS: "+assets.length+" browser JavaScript assets checked for "+
  fingerprints.length+" private EST/ACT bank signatures.");
