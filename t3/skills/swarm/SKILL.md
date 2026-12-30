---
name: swarm
description: "T3 Code parallel agents for swarm, Swann or explicit requests for an agent team. Split independent investigations, verify evidence and synthesize once."
---

# Swarm in T3 Code

Invocation requests parallel work. Keep the parent thread responsible for the result. Respect the user's worker count, provider, model, read-only scope and budget.

1. Map independent questions and success criteria. If the terrain is unclear, scout first with a few read-only agents. Combine overlapping tracks. For a trivial lookup work directly unless parallelism was explicitly requested.
2. Launch independent briefs together within the available capacity. Batch excess tracks. Give each worker the goal, scope, permitted files, evidence required, and a stop condition. No nested delegation. Separate writers by file ownership or checkout.
3. Use native agents for the current provider and inherited settings when supported. For a different provider, explicit settings, background work or a separate checkout use T3 delegate_task. Read orchestrator_capabilities once per thread before the first T3 delegation. Follow T3's returned next action. Use isolation worktree for separate checkouts. Never create top-level threads for workers.
4. For swarm research and scouting, default to the T3 opencode provider with model opencode-go/deepseek-v4.1-flash. Use low effort via target.options only when advertised. Keep the parent model for synthesis. Respect explicit overrides. If T3 does not offer the selected provider or model, report the gap and stop that delegation. Never silently substitute a different model or a direct DeepSeek endpoint. Never send secrets.
5. Collect every result, including failures. Ask for concrete file and line references, commands, measurements, contradictions and unresolved risks. Keep long reports in separate files under ~/.t3/scratch/swarm/<unique-run>/ when needed. Preserve original evidence for synthesis.
6. Always read the complete reports in the parent. Resolve contradictions against primary sources and reproduce consequential claims. For a remaining high-impact assumption run a focused experiment or fresh independent review, then revise once. Report verified findings, tests, and remaining gaps. Never treat a failed worker as a clean review.
