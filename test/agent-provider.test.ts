import test from "node:test";
import assert from "node:assert/strict";
import { createAgentModelCall } from "../lib/domain/agent-provider.ts";
import { normalizeAgentInput, runStudyAgent } from "../lib/domain/study-agent.ts";

const provider={
  endpoint:"https://model.fixture.invalid/v1/chat/completions",
  token:"fixture-token-do-not-use",
  model:"openai/gpt-5.4-mini",
};

test("AI gateway sends compatible tool-use payload without exposing credentials in prompt",async()=>{
  const requests:unknown[]=[];
  const fakeFetch:typeof fetch=async (url,options)=>{
    assert.equal(url,provider.endpoint);
    assert.equal(options?.method,"POST");
    assert.equal(new Headers(options?.headers).get("Authorization"),
      "Bearer fixture-token-do-not-use");
    requests.push(JSON.parse(String(options?.body)));
    return new Response(JSON.stringify({choices:[{message:{
      content:null,tool_calls:[{type:"function",id:"read_sat",
        function:{name:"get_progress_snapshot",arguments:"{}"}}],
    }}]}),{status:200,headers:{"Content-Type":"application/json"}});
  };
  const model=createAgentModelCall(provider,[{
    type:"function",function:{name:"get_progress_snapshot",parameters:{
      type:"object",properties:{},
    }},
  }],fakeFetch);
  const output=await model([{role:"system",content:"Private study rules"},
    {role:"user",content:"Analyze my SAT mistakes"}],"required");
  assert.equal(output.tool_calls?.[0].function.name,"get_progress_snapshot");
  const payload=requests[0] as Record<string,unknown>;
  assert.equal(payload.model,provider.model);
  assert.equal(payload.tool_choice,"required");
  assert.equal(payload.max_completion_tokens,1300);
  assert.equal(payload.parallel_tool_calls,true);
  assert.ok(!JSON.stringify(payload).includes(provider.token));
});

test("real OpenAI-compatible transport and bounded tool loop propose changes but never commit",async()=>{
  let calls=0;
  const wireBodies:Record<string,unknown>[]=[];
  const fakeFetch:typeof fetch=async (_url,options)=>{
    const body=JSON.parse(String(options?.body)) as Record<string,unknown>;
    wireBodies.push(body);
    ++calls;
    const message=calls===1 ? {
      content:null,tool_calls:[{type:"function",id:"progress_tool",
        function:{name:"get_progress_snapshot",arguments:"{}"}}],
    } : calls===2 ? {
      content:null,tool_calls:[{type:"function",id:"draft_tool",
        function:{name:"propose_study_plan",arguments:JSON.stringify({tasks:[{
          title:"Review original SAT reading evidence",
          category:"Craft & Structure",estimatedMinutes:20,
        }]})}}],
    } : {content:"I checked your SAT progress. Approve the proposed task before saving."};
    return new Response(JSON.stringify({choices:[{message}]}),{status:200});
  };
  const model=createAgentModelCall(provider,[],fakeFetch);
  let databaseWrites=0;
  const output=await runStudyAgent(
    normalizeAgentInput({goal:"Make a SAT practice plan"}), "System owned rules",
    model,async (tool,args)=>{
      if(tool==="get_progress_snapshot")return {
        summary:"Read my actual submitted scores",value:{target:1500},
      };
      if(tool==="propose_study_plan")return {
        summary:"Draft created; not saved",
        value:{saved:false,requiresApproval:true},
        proposedTasks:(args.tasks as any[]).map(item=>({
          title:item.title,category:item.category,
          estimatedMinutes:item.estimatedMinutes,
        })),
      };
      databaseWrites++;
      throw Error("Unknown or disallowed tool");
    },
  );
  assert.equal(calls,3);
  assert.equal(databaseWrites,0);
  assert.equal(output.proposedTasks.length,1);
  assert.equal(output.steps[0].tool,"get_progress_snapshot");
  assert.deepEqual(wireBodies.map(item=>item.tool_choice),["required","auto","none"]);
  assert.ok(JSON.stringify(wireBodies[2]).includes("draft_tool"));
  assert.ok(!JSON.stringify(wireBodies).includes(provider.token));
});
test("AI transport fails closed for provider errors and malformed replies",async()=>{
  const rejected=createAgentModelCall(provider,[],async()=>new Response("Not available",{
    status:429,
  }));
  await assert.rejects(rejected([{role:"user",content:"help"}],"required"),
    /unavailable or out of credits/);
  const malformed=createAgentModelCall(provider,[],async()=>new Response(
    JSON.stringify({choices:[{message:{content:null}}]}),{status:200},
  ));
  await assert.rejects(malformed([{role:"user",content:"help"}],"required"),
    /no usable response/);
});

test("usage counts valid tool rounds and English responses but excludes unusable provider replies",async()=>{
  let observed=0;
  const run=(message:unknown, choice:"auto"|"required"|"none"="auto")=>
    createAgentModelCall(provider,[],async()=>Response.json({choices:[{message}],usage:{prompt_tokens:100,completion_tokens:20}}),
      async()=>{observed++})([{role:"user",content:"Help"}],choice);
  for(const invalid of [undefined,{}, {content:null},{content:" "},{content:"شرح"},
      {content:null,tool_calls:[]},{tool_calls:[{}]}])
    await assert.rejects(run(invalid),/no usable response/);
  await assert.rejects(run({content:"No tool call."},"required"),/no usable response/);
  assert.equal(observed,0);
  await run({content:null,tool_calls:[{id:"step",type:"function",
    function:{name:"get_progress_snapshot",arguments:"{}"}}]},"required");
  await run({content:"Start with linear equations."},"none");
  assert.equal(observed,2);
});
