# SAT Studio: Real AI Study Agent

This is a separate AI Study Agent page. It uses a genuine language model with
server-side tool calls, not the deterministic fallback of the original SAT Tutor.

## Features

- Read authenticated learner score history, category practice statistics,
  completed mock exams, and the target SAT score.
- Read selected mistakes from the learner's already-graded review history,
  not ungraded test questions or classroom files.
- Inspect existing study calendar tasks and available original practice skills.
- Draft one to five study/calendar tasks with duration, skill, and optional date.
- Require an explicit learner click before saving any proposed task through
  SAT Studio's existing versioned workspace synchronizer.
- Show a tool-use trace explaining which registered tools were used.

## Authentication and AI gateway

On Vercel, the agent prefers the AI Gateway using an existing
AI_GATEWAY_API_KEY or VERCEL_OIDC_TOKEN (Vercel OIDC is injected by the platform
when available). By default, the chosen model is openai/gpt-5.4-mini.
Set AI_GATEWAY_MODEL on the server to select another supported tool-capable
gateway model.

For non-Vercel installations, the existing server-side OPENAI_API_KEY is
supported. OPENAI_AGENT_MODEL can override the existing OPENAI_MODEL.

Never paste API keys into chats, GitHub issues, source code, or committed files.
All credentials must be configured as server-side secrets. AI Gateway access
may require activation of billing or credits by the project owner. A configured
credential does not guarantee available credits; confirm with a real
authenticated model request after deployment.

## Safety and reliability

- Cloud session required; only the server reads the learner ID.
- Model tool calls are limited to registered read-only study tools and a
  proposal-only planning tool. Unknown tool names are rejected.
- Three bounded model rounds and at most eight tool calls per request.
- Duplicate or malformed tool-call IDs are rejected before executing that round's tools.
- Large tool results are capped at 9,000 characters using valid JSON
  truncation envelopes rather than corrupting the next model message.
- Twelve requests per learner per hour.
- No arbitrary code execution, uncontrolled browsing, or autonomous
  background monitoring.
- No claims of official College Board content, scoring, or affiliation.
- No examination answer keys from active or ungraded tests.
- Unapproved agent actions never write to cloud or local workspaces.
- The AI agent fails explicitly when model access is unavailable. It does
  not substitute prewritten chatbot answers.

## Verify before releasing to production

1. Run npm run typecheck, npm test, npm run build and npm run test:integration.
2. Confirm Vercel AI Gateway OIDC or API key and usable model credits.
3. Sign in to a real learner account and open AI Study Agent from the sidebar.
4. Ask the agent to analyze grades and inspect graded mistakes. Confirm
   output comes from the authenticated learner's own data only.
5. Draft a study plan and verify nothing appears in Study Calendar before
   approval. Approve, refresh, and verify the existing workspace sync.
6. Verify signed-out requests fail and that model/provider errors do not
   silently change data or falsely claim an AI answer.
7. Confirm the production hostname points to the intended GitHub commit.

The tool-backed agent is implemented on demand. The deployment, live
model connectivity, and Gateway credit authorization remain separate
operational verification steps.
