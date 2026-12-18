/**
 * After `next build`, fail if hidden exam-bank source text appears inside
 * downloadable browser JavaScript. Server-side compiled files are excluded.
 * A set of independent explanation fingerprints protects old and new banks.
 */
import assert from "node:assert/strict";
import { contextPractice } from "../lib/content/context-practice.ts";
import { satExamMathInputQuestions } from "../lib/domain/math-response.ts";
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
// Check every edition, including numeric questions from interrupted legacy exams.
const questions=(await Promise.all([
  "lib/content/math-practice.json","lib/content/section-choices.json","lib/content/section-numeric.json",
  "lib/content/mastery-skills.json", "lib/content/diagnostic-skills.json", "lib/content/practice-skills.json",
  "lib/content/form-b-choices.json", "lib/content/form-b-numeric.json", "lib/content/archived-skills.json",
  "lib/content/exam-choices.json", "lib/content/exam-numeric.json",
  "lib/questions.json", "lib/content/sat-questions.json", "lib/content/sat-numeric.json",
].map(async file => JSON.parse(await readFile(resolve(file), "utf8"))))).flat();
questions.push(...satExamMathInputQuestions, ...contextPractice);
const fingerprints=[...new Set(questions.map(question=>question.explanation))];
assert.ok(fingerprints.every(value=>typeof value==="string"&&value.trim()));
assert.ok(fingerprints.length>=40,"SAT source bank has too few private explanations to audit.");
const assets=await scripts(root);
assert.ok(assets.length>0,"No browser JavaScript generated; run next build first.");
const content=await Promise.all(assets.map(path=>readFile(path,"utf8")));
for(const phrase of fingerprints){
  for(let index=0;index<content.length;index++){
    const escaped=JSON.stringify(phrase).slice(1,-1);
    assert.ok(!content[index].includes(phrase) && !content[index].includes(escaped),
      "Private answer explanation leaked into browser asset: "+assets[index]);
  }
}
console.log("PASS: "+assets.length+" browser JavaScript assets checked for "+
  fingerprints.length+" private SAT answer explanations.");
