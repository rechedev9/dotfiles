# herd

herd runs coding agents as a plan. You write a `plan.json`. herd launches the worker of each `argv` or `template` step in its own Herdr terminal through the `hc` CLI (a `sendTo` step tries to reuse a live worker instead), watches it, and decides from a result file whether the step is done.

## What it is

A person who starts several agents by hand has to watch each one. They have to know when a worker has finished, stalled, or written a bad result. herd does that with fixed rules instead of a model:

- A step is a worker (an agent or a plain program) plus a brief.
- Steps can wait for other steps (`needs`), run only after a given verdict (`when`), and hand more work to a worker that is still alive (`sendTo`).
- A worker reports by writing a file whose first line is `VERDICT: <name>`. The plan lists the allowed verdicts.
- herd relaunches, repairs, times out and reports in the same way every time. It keeps a journal, so a run can be resumed.

Only the first line of the result file decides the verdict. herd does not look at the rest, but it reads the whole file each time it checks. What the verdicts mean is up to the plan.

## Requirements

- Node 26 or newer. Node runs the TypeScript in `src/` directly. There is no build step and there are no dependencies.
- The `hc` command on your `PATH`. herd calls it to list templates, launch, read, send to, and stop terminals. `herd validate` needs it too, to read the template names.

`package.json` declares `"bin": {"herd": "bin/herd.mjs"}`. `bin/herd.mjs` has a `node` shebang and imports `src/cli.ts`. Put it on your `PATH` as `herd`, or run it by path:

```bash
node bin/herd.mjs validate plan.json
```

### Windows

herd runs on Windows with the same Node and `hc`:

- Put it on the `PATH` with a launcher, since Windows does not read the shebang: a `herd.cmd` that holds `@node "<repo>\herd\bin\herd.mjs" %*`, and for Git Bash a `herd` script that runs `exec node "<repo>/herd/bin/herd.mjs" "$@"`. Under `hc run ... -- herd run plan.json`, herd reports to its parent through either launcher.
- `hc` reads its templates from `%APPDATA%\herdr-core\templates`, not `~/.config/herdr-core/templates`.
- Paths in `output` and `owns` may use `\` or `/`; herd compares them with `/`, so `..\x` and `briefs\a.md` are refused as they are elsewhere. `codex.exe` and `codex.cmd` count as `codex`.
- Git Bash turns an argument that starts with `/` into a Windows path. Set `MSYS_NO_PATHCONV=1` before you pass one, such as a slash command, to an agent from Git Bash.

herd keeps its runs in `~/.herd`. Set `HERD_HOME` to use another directory. A relative path is resolved against the directory that herd starts in.

## Commands

```text
herd validate <plan.json>   check a plan; nothing is launched
herd run <plan.json>        run a plan, or resume it
herd status <run id|dir>    what the journal says about each step
```

Each command takes exactly one argument. Anything else prints the usage and exits with 2.

| Command | Exit | Meaning |
| --- | --- | --- |
| `validate` | 0 | The plan is valid. It prints `ok: <n> step(s), run "<id>"`. |
| | 2 | The plan is invalid, is not JSON, or `hc templates` failed. The problems go to stderr, one per line. |
| `run` | 0 | Every step is `done` or `skipped`. |
| | 1 | At least one step is `failed` or `canceled`, or herd stopped with an error (for example, the run is already active). |
| | 2 | The plan is invalid, or the usage is wrong. |
| | 130 | The handler for SIGINT, SIGTERM or SIGHUP ended herd. |
| `status` | 0 | It printed the state of the run. |
| | 2 | There is no journal for that run, or the usage is wrong. |

`run` checks the plan the same way `validate` does, then launches it. It prints a line for the main progress of each step (launched, sent, kept, done, failed, skipped, canceled, blocked, asked for a valid result), then `run <id>: <ok|failed> (<run dir>/summary.json)` when it ends normally. The full record of events is in `journal.jsonl`.

`status` takes a run id, or a directory (an argument that is absolute or contains `/` is a directory). It prints `run: ok`, `run: failed`, `run: running` (a live herd holds the lock) or `run: stopped before the end`. Then it prints one line per step with a journal entry: `<step>  <status>  <verdict or ->  launches=<n>  <reason>`. Here `launches` counts the `step_launched` and `step_sent` events of the whole journal, over all invocations of the run. A launch that failed is not counted. It differs from `launches` in `summary.json` (see the run directory).

## The plan

A plan is one JSON object. A field that is not listed here is rejected, at every level.

```json
{
  "version": 1,
  "run": {
    "id": "feature-x",
    "cwd": "/work/repo",
    "concurrency": 3
  },
  "steps": [
    {
      "id": "build",
      "argv": [
        "claude"
      ],
      "brief": "briefs/build.md",
      "output": "build.md",
      "verdicts": {
        "done": "the feature is built and the tests pass",
        "blocked": "the feature cannot be built as briefed"
      },
      "timeoutSec": 5400,
      "owns": [
        "src/feature"
      ]
    },
    {
      "id": "review",
      "argv": [
        "codex",
        "--no-daemon"
      ],
      "brief": "briefs/review.md",
      "output": "review.md",
      "verdicts": {
        "ok": "the change has no problem that must be fixed",
        "issues": "the change has a problem that must be fixed"
      },
      "needs": [
        "build"
      ],
      "when": {
        "step": "build",
        "verdict": "done"
      }
    },
    {
      "id": "fix",
      "sendTo": "build",
      "brief": "briefs/fix.md",
      "output": "fix.md",
      "verdicts": {
        "done": "every problem of the review is fixed"
      },
      "needs": [
        "review"
      ],
      "when": {
        "step": "review",
        "verdict": "issues"
      },
      "owns": [
        "src/feature"
      ]
    },
    {
      "id": "review2",
      "argv": [
        "codex",
        "--no-daemon"
      ],
      "brief": "briefs/review2.md",
      "output": "review2.md",
      "verdicts": {
        "ok": "the change has no problem that must be fixed",
        "issues": "the change has a problem that must be fixed"
      },
      "needs": [
        "fix"
      ],
      "when": {
        "step": "review",
        "verdict": "issues"
      }
    }
  ]
}
```

This plan builds, reviews, and, when the review finds issues, sends the fix to the builder that is still alive and reviews again. Relative `brief` paths are resolved against the directory of `plan.json`.

### plan

| Field | Rules |
| --- | --- |
| `version` | Must be `1`. |
| `run` | An object. |
| `steps` | A non-empty array of steps. |

### run

| Field | Rules |
| --- | --- |
| `id` | 1 to 12 characters of `a-z`, `0-9` and `-`. It cannot start with `-`. It names the run directory, the terminals and their labels. |
| `cwd` | An absolute path of an existing directory. Workers start there. |
| `concurrency` | Optional. A positive integer: how many steps run at the same time. Default 5. A finished step gives its slot back even when its worker stays alive for a later `sendTo` step, so waiting workers use no slot. When steps wait for a slot, the one that comes first in the plan gets it. |

### step

| Field | Rules |
| --- | --- |
| `id` | 1 to 16 characters of `a-z`, `0-9` and `-`. It cannot start with `-`. Unique in the plan. |
| `argv` | The program that does the step: an agent or a plain program. A non-empty array of non-empty strings. Each argument is its own item. `argv[0]` has no whitespace, and is not the name of an `hc` template (hc would run the template). If `argv[0]` is `codex` (by its base name), `argv` must contain `--no-daemon`. herd adds the task line as the last argument. |
| `template` | The name of an `hc` template (`hc templates`). hc starts the command of the template and gives the worker the text of the template, then the task line, as its first message. The worker counts as an agent. Only the name is part of the step: a change to the template file does not run a kept step again. `herd validate` rejects a template whose command runs `codex` (first word, any path) without `--no-daemon`, as it does for an `argv` step. |
| `sendTo` | A step id. The step has no program of its own: herd sends its brief to the worker of that step (see "sendTo" below). The target must have `argv` or `template`, and must be in this step's `needs`, directly or through other steps. Exactly one of `argv`, `template` and `sendTo` is required. |
| `brief` | Path to the brief file. It must be a file. A relative path is resolved against the directory of `plan.json`. |
| `output` | Where the worker writes its result: a path relative to the run directory. It must stay inside the run directory, must not be `briefs`, `screens`, `blockers`, `stale`, `journal.jsonl`, `summary.json` or `lock` (or a path inside them), and must be different for each step. Paths are compared after normalization (`x` and `./x` are the same). It must be a file path: not `.`, and not the directory of another output (`result` with `result/detail` is rejected). |
| `verdicts` | An object with at least one verdict. Each key is a verdict name (a lowercase letter, then lowercase letters, digits and `_`). Each value is a text with at least one character that is not whitespace, and says when the verdict applies. Workers see this text. |
| `timeoutSec` | Optional. A positive integer. Default 3600. |
| `needs` | Optional. An array of step ids that must end before this step starts. No duplicates, no step that does not exist, not the step itself, no cycles. |
| `when` | Optional. `{"step": <id>, "verdict": <name>}`, and nothing else. The step runs only if that step ended with that verdict. The named step must be in `needs`, directly or through other steps. The verdict must be one of its verdicts. |
| `owns` | Optional. A non-empty array of paths, relative to `run.cwd` and inside it, that the step may change. See below. |

Rules between steps:

- Two steps that use the same `sendTo` worker must be ordered: one needs the other, directly or through other steps. Otherwise they could run at the same time on one worker.
- Two steps with overlapping `owns` must be ordered in the same way. A path covers another when it is the same path or a directory above it. `.` covers everything.
- `owns` is checked only when the plan is validated. herd does not enforce it while the run goes on, and does not tell the worker about it.

## The result contract

herd writes the brief of each launch to `<run dir>/briefs/<step id>.md`. It is the text of your brief file followed by this block. For a `sendTo` step, it also adds a paragraph before the block that names the brief and the result of the step whose worker it goes to ("Earlier work. ... If you did not do that work yourself, read both first.").

```text
---
Result contract. It was added by herd and it wins over anything above that conflicts with it.
- Write your result to this file: <run dir>/<output>
- The first line of that file is exactly one of these verdicts, without the text in parentheses:
  VERDICT: <name>    (<definition>)
  ...
- Do not send messages to other terminals (no `hc send`) and do not start other agents.
- When the file is written, stop.
```

The worker gets only this task line. A new worker gets it as its last argument (after the text of the template, for a `template` step). A worker that is kept gets it with `hc send`.

```text
Read the file "<run dir>/briefs/<step id>.md" and do exactly what it says.
```

A step is **done** when both are true:

1. The result file exists and its first line is exactly `VERDICT: <name>`, and `<name>` is a verdict of the step. A leading byte order mark and a final `\r` are ignored. Nothing else on that line is allowed.
2. The worker is not working: its agent status is idle or done, or the program has exited. A status of working, blocked or error does not count. A plain program reports no status, so it counts as working until it exits. herd takes `claude` and `codex` (the base name of `argv[0]`) and the worker of every `template` step as agents, and any other program as a plain program.

A file that is valid while the worker still works is not enough. The verdict becomes the verdict of the step. A different verdict is not a failure: `issues` is a finished step. Only `when` and the summary use it.

Before every launch, an existing result file is moved to `stale/`. A result from before the launch is never accepted.

## When things go wrong

A step may launch at most **2** times, the first one included. Every launch has the full timeout. A relaunch uses a new terminal named `<run id>-<step id>-2` (the first is `<run id>-<step id>`).

| Case | What herd does |
| --- | --- |
| `hc run` fails | Counts as a launch. Tries once more. A second failure fails the step. |
| The terminal is gone, or the program exited without a valid result | Relaunches. A second time fails the step. |
| The agent reports `error` | Relaunches. A second time fails the step. |
| Timeout: more than `timeoutSec` (default 3600 s) since the launch, seen when herd looks at a worker that is running and has no finished valid result. A worker that is still working can time out even if it already wrote a valid file. | Relaunches. A second time fails the step. A worker that stays blocked does not use this timeout; it has the 1800 s limit above. After it is unblocked, the clock of the launch still applies, so the blocked time counts. |
| The worker never starts its turn: it is idle and its turn counter did not move for 180 s after herd gave it work | Relaunches. A second time fails the step. |
| **Invalid result**: the turn ended and the file is missing, has no verdict on the first line, or has a verdict the plan does not list | herd looks twice, at least 10 s apart. If it is still invalid, it sends one repair message to the worker. If the repair cannot be sent, the step is relaunched. If the worker ends a turn again with an invalid result, the step **fails**, with no relaunch. One repair per launch. If the worker never ends another turn after the repair, the timeout or the 180 s start limit above applies. |
| **Silent**: an agent (`claude` or `codex`) reports no status for 45 s after herd gave it work. It shows a dialog that `hc` does not see, such as the folder trust question of Codex. | The same as blocked: the screen goes to `blockers/<step id>.md`, the parent is told once, and the step goes on when the agent reports. After 1800 s the step **fails**, with no relaunch. |
| **Blocked**: the agent reports `blocked` | herd writes `blockers/<step id>.md` with the screen, and tells its parent (see below). The same block is reported once. If the worker is unblocked, the step goes on. If it stays blocked for 1800 s, the step **fails**, with no relaunch. |

The repair message:

```text
herd: the result file <path> is missing, or its first line is not one of: VERDICT: <a> | VERDICT: <b>. Write it as the contract at the end of "<brief path>" says, then stop.
```

Before herd kills a lost worker, it saves its last 200 screen lines to `screens/<step id>-<n>.txt`.

What follows a failed step:

- A step that needs a `failed` or `canceled` step is `canceled`. The other steps still run.
- A `skipped` step does not cancel the steps that need it. A step whose `when` names a skipped step is skipped too.
- The run is `ok` when every step is `done` or `skipped`. Otherwise it is `failed`.

While a worker is running, herd waits with `hc wait` (up to 120 s; up to 45 s while an agent has reported no status) and then looks at it, never more often than every 3 s. While a worker is blocked or silent, herd does not call `hc wait`: it looks at the worker every 15 s.

### Folder trust

Claude Code, Codex and the Antigravity CLI ask whether they may trust a folder the first time they start in it, and no permission flag skips the question (`--dangerously-skip-permissions` and `--yolo` do not). A step whose worker asks it is reported as a blocker. To avoid the question:

- Claude Code keeps the answer for the folder and for every folder under it. Answer it once in the repository, or in a directory above your repositories.
- Codex keeps the answer for the repository. For one launch, this argument answers it without saving anything: `-c`, `projects.<absolute run.cwd>.trust_level="trusted"`. Codex splits the key at each dot, so it works only for a path without dots.
- The Antigravity CLI (`agy`) keeps the answer for that exact folder only. For one launch, these arguments answer it without saving anything: `--settings`, `{"trustedWorkspaces":["<absolute run.cwd>"]}`.

### sendTo

A `sendTo` step is sent to the live worker of its target when that worker is alive and free: it has reported a status, and the status is not `working`, `blocked` or `error`. If the worker is not free, or the send fails, herd stops it and launches a new worker with the `argv` or the `template` of the target. The worker of a step with `sendTo` steps stays alive after the step is done. It is stopped when the last of those steps ends.

## The run directory

The run directory is `<home>/runs/<run id>`, with `<home>` being `HERD_HOME` or `~/.herd`.

| Path | Holds |
| --- | --- |
| `journal.jsonl` | One JSON object per line, appended and synced: `{"at": <ms>, "type": ..., "step": ...}`. Types: `run_start`, `step_launch_intent`, `step_launched`, `step_sent`, `step_send_failed`, `step_launch_failed`, `step_repair`, `step_blocked`, `step_unblocked`, `step_done`, `step_resumed`, `step_failed`, `step_skipped`, `step_canceled`, `notified`, `notify_failed`, `run_end`. A torn last line is ignored. |
| `summary.json` | Written at the end: `run`, `status`, `dir`, and for each step `id`, `status` (`done`, `failed`, `skipped` or `canceled`), `output`, `launches` and, when they apply, `verdict` (done steps) and `reason` (failed and canceled steps). `launches` counts the launches and sends of this invocation, failed launches included. It is 0 for a kept, skipped or canceled step. |
| `briefs/<step id>.md` | The brief with the contract, as each worker reads it. |
| the `output` paths | The result files of the steps. |
| `stale/` | Result files that were set aside before a launch: `<step id>.<attempt>.<ms>`. |
| `screens/` | Screen captures of lost workers: `<step id>-<n>.txt`. |
| `blockers/` | `<step id>.md`: the terminal address, the command to attach (`hc attach <address>`) and the last 80 screen lines. |
| `lock` | The pid of the herd that holds the run. A second `herd run` on the same run is refused while that pid is alive. A lock of a dead process is ignored. |

### Resume

Run the same `herd run <plan.json>` again. The run id picks the run directory, and the journal is appended.

- First, herd asks `hc` to kill and remove every terminal that has the label `herd.run=<run id>`. These are workers of an earlier herd. herd does not check that `hc` managed to.
- A step is **kept** (not launched, logged as `kept`) when its last `step_done` in the journal has the same hash as today and was not launched again after, and its result file is still valid. Its verdict is read from the result file as it is now. If you edit the file of a kept step to another allowed verdict, the `when` of later steps use the new verdict, and the producer is not run again. The hashes of later steps hold no result content, so they do not change.
- The hash covers all the fields of the step (the absolute `brief` path too), the text of the brief file, the contract, and the hashes of the steps it needs. A step whose hash changed is not kept, and neither is any step downstream: each is considered again under its `needs` and its `when`, and launched if they allow it. Trailing whitespace at the end of the brief is trimmed before hashing, so it changes nothing. `run.cwd` and `run.concurrency` are not part of any hash.
- A step that failed, was canceled or was skipped before is considered again on every run under the usual rules: its needs, its `when`, and the keep rule above. For example, a step can be canceled again without a launch if a step it needs fails again.

## Run herd in its own terminal

Start herd as the program of its own terminal:

```bash
hc run --bg --name my-run --cwd "$PWD" -- herd run plan.json
```

herd reports only when it finds this case: `HC_TERMINAL_ID` is set, `hc get` for that terminal shows the pid of herd, and the terminal has a parent. It then sends two kinds of message to the parent with `hc send`:

```text
herd <run id> blocker step=<step id> detail=<run dir>/blockers/<step id>.md
herd <run id> final status=<ok|failed> summary=<run dir>/summary.json
```

A message is tried up to 5 times, with 10 s, 20 s, 30 s, 40 s and 50 s of wait after each failure. Each try is journaled (`notified`, `notify_failed`). If herd runs in a terminal that it is not the program of, for example as a command inside an agent's terminal, it sends nothing: its output and its exit code are the report. No `final` message is sent if herd stops with an error. A signal can also stop it before the message; see below.

Text that `hc` types into the terminal of herd is ignored.

Workers are terminals started with `hc run --bg --no-notify`, in `run.cwd`, named `<run id>-<step id>` and labeled `herd.run=<run id>` and `herd.step=<step id>`. When herd ends, it asks `hc` to kill and remove every worker it started and did not remove. On SIGINT, SIGTERM or SIGHUP, it asks `hc` to kill and remove every terminal with its `herd.run` label, and exits with 130. The handler is installed after the plan is validated. It does not stop the run loop, so a signal that comes late may arrive after `run_end` was journaled or after the `final` message was sent; an interrupted run may lack those records. Cleanup is best effort: herd does not check whether `hc` managed to kill or remove a terminal. If herd is killed in a way it cannot catch, or a kill failed, the workers stay until the next `herd run` of that run id, which tries again for the terminals that `hc ls` returns for the label.

## Templates

`templates/` holds six `hc` templates. Each one fixes the command (the model and the permission flags) and the rules of a role. Link them into `~/.config/herdr-core/templates/` to use them:

| Template | Role |
| --- | --- |
| `build-sonnet`, `build-codex` | Builders. They change what the brief asks for and do not commit or publish. |
| `review-opus`, `review-codex` | Reviewers. Read-only; they may run commands that change nothing. |
| `orch-claude`, `orch-codex` | Sub-orchestrators. They are not steps of a plan: a main session starts one with an approved plan (`hc run --bg --name orch-x --cwd <repository> orch-claude "<task>"`). It writes `plan.json` and the briefs, runs herd, verifies the result, and sends up only a question, a blocker or the final report. |

## Tests

```bash
npm test
```

This runs `node --test 'test/*.test.ts'`. The tests use a virtual clock and an in-memory `hc`, so they need no real terminals. `test/hc.test.ts` runs the real `hc` client against a stand-in program. `test/fake-worker.mjs` is a stand-in worker for a run against a real `hc`: `fake-worker.mjs <mode> <seconds> "<task line>"`, with the modes `ok`, `issues`, `none`, `garbage` and `hang`.
