# The audits

Commit messages cite identifiers like `GALIC-F1`. This is what they refer to.

No perspective pass has been run against this project: none of the lenses the
audit lists in this workspace are named after, which is why the identifiers read
`GHEAD` and `GFOR` rather than a perspective. The findings here were produced by
three other things: a class swept from another project, a method borrowed from
outside, and the auditor reading a change before it shipped.

**19 findings, 17 closed, 2 open**, across one sweep, one borrowed method campaign
and two auditor passes.

Held to the workspace queue this project is built from by
`tools/check-audit-status.mjs`, which fails if a row here says anything the
queue does not. Until tick 164 this file did not exist, and an identifier in a
sibling project's commit log pointed at nothing a reader could open.

## `self`, swept from elsewhere (not an audit pass)

Not a perspective and not an agent. Findings raised against this project while
a class found somewhere else in the workspace was being swept across all eight,
kept here because commit messages cite them like any other.

13 findings, 12 closed.

| id | severity | status | finding |
|---|---|---|---|
| `GALIC-F1` | medium | fixed, tick 118 | The README claims MIT and the repository carries no LICENSE file and no gate holding the claim |
| `GFOR-F1` | medium | fixed, tick 175 | Under forced colours the 76 slow marks become the same colour as the other 705, and the page is about the difference |
| `GGRP-F1` | medium | fixed, tick 182 | serve.mjs kills a process group the spawn never creates, so cleanup off Windows leaves the server running |
| `GHEAD-F1` | medium | fixed, tick 224 | The h1 ships empty and is written by script, so a slow or blocked load has no headline at all |
| `GMED-F1` | medium | fixed, tick 179 | Every published percentile was the sixth smallest of ten runs, called a median |
| `GPRO-F1` | medium | fixed, tick 181 | The claims header says figures are counted and only the latencies were swept, not the ten multiples |
| `GPRE-F1` | low | fixed, tick 165 | npm run verify started a server and handed the same missing browser to every gate in turn |
| `GPRO-F2` | low | fixed, tick 181 | check-promises' first rule asked for a variable name and failed a gate that was right |
| `GHEAD-F2` | low | fixed, tick 232 | The headline in index.html is held against the build and against nothing else |
| `GDESC-F1` | medium | fixed, tick 232 | The description a search result and an unfurl card show says the correct harness is the one that stops sending, and it is the obvious one |
| `GTITLE-F1` | low | fixed, tick 232 | The title was the word gatewaylab, so the tab, the bookmark and the search result named the project and said nothing |
| `GEXIT-F1` | medium | fixed, tick 232 | The page had no link on it at all, so a reader who arrived from a card or a search result had no way to the source |
| `GNAV-F1` | low | open | One h1 and no other heading, and the table section has no accessible name, so the page is one stop for a reader navigating by structure |

## Borrowed method, 2026-12-22: a mutation campaign, and what it honestly found

60 single edits to `src/lib/harness.mjs`, run against `npm run check`. **24 caught, 40%**, one of them by not terminating. That number looks bad and mostly is not, and saying why matters more than the number.

`check:harness` runs the live harness and asserts its **shapes**: that the open loop dispatched what was due to within one request, that the closed loop's gap is at least nine tenths of a stall while the open loop's is under half, and that dispatch slip at p99 is under a fifth of the effect. That is the right gate for a load measurement. Pinning six figures to a timing experiment would be a gate that fails on a busy afternoon, and a mutant that moves a number inside those tolerances is not a gap in it. The rest of the library only reaches a reader through `drill.json`, which changes when `npm run drill` is run, and a campaign cannot run a live timing drill once per mutant or compare two runs of it if it did.

So one finding, and it is the one the campaign actually earned.

1 finding, 1 closed.

| id | severity | status | what |
|---|---|---|---|
| `GWMUT-F1` | **medium** | fixed, tick 246 | Nothing held the pairs the chart plots. `src/main.ts` draws one dot per request from `drill.json`, and changing `samples.push([t0-origin, took])` to `t0+origin` survived every gate: every timestamp becomes about twice the Unix epoch in milliseconds and the chart is a vertical line at the right edge. `check:samples` holds the committed pairs to the drill's own parameters, so it cannot drift from the drill it describes: every `at` inside the duration, every `took` at least the server's base latency and no more than a stall plus the base with a quarter stall of slack, the open loop's count within 2% of rate times duration, and its sorted dispatch gaps exactly `1000/rate`. All six breaks fail, including that mutation's exact effect. |

### My own property was wrong first

The gate's first version asserted the stored sample array was in time order, and it failed on the committed data four times. That was the property, not the data: `openLoop` pushes a sample when a response arrives, so the array is in completion order and nothing ever claimed otherwise. Sorted, the committed gaps are exactly 10 ms, all 599 of them, because dispatch is arithmetic and not measurement. The exact version is the stronger gate, so the mistake improved it.

### The campaign tool had to be fixed twice to produce this

`start+i*gap` changed to `start-i*gap` sits inside `for (let i = 0; ; i++)` whose only exit tests `at-start >= durationMs`. Subtract and that is never true. The campaign sat on it for thirty minutes with no timeout, and when the hung process was killed, the `finally` that puts the file back never ran: a mutated `src/lib/harness.mjs` was left in the working tree. A tool that edits source has to survive its own death and not only its own exceptions, so originals now go to a sidecar file that is checked at startup and removed on a clean exit, and each mutant gets three times the baseline and no less than thirty seconds, after which not finishing counts as caught, which is what it is.

## Auditor, 2026-12-24: shapes a drill could produce, and the run it did produce

3 findings, 2 closed.

| id | severity | status | what |
|---|---|---|---|
| `GWMUT-F2` | **medium** | fixed, tick 247 | `GWMUT-F1` held the plotted pairs to the drill's own parameters, which every one of these passes: the open loop's points halved, 25 of the 165 closed points dropped while the caption still says 165 requests, and both loops flat with no stall at all. Each is a shape this drill could have produced, which is all those properties ask. The chart now has to reproduce a row of `runs` exactly, through the same `percentile` the harness used, and the caption's count has to be the number of points there are: 165 closed requests, p95 32 against 335, ratio 10.5, which is `runs[2]`. All three of the auditor's breaks fail it. |
| `GWMUT-F3` | low | fixed, tick 247 | The property list called the open loop's spacing check `ordered`, "the schedule does not go backwards", and the check sorts the dispatch times before measuring the gaps, so going backwards is exactly what it cannot see. Renamed to what it does. |
| `GWMUT-F4` | note | open | A single sample's latency moved by 1ms is invisible: the oracle is the run summary, and a percentile does not move for one point. Pinning every point would mean committing the samples as their own oracle, which is what they already are. Written down rather than closed, because the gate holds the shape and the summary and not each pair. |

## Auditor rounds 4 and 6, 2026-12-25: the header said no pass had been run, above two
that had, and every count was wrong

2 findings, 2 closed.

| id | severity | status | finding |
|---|---|---|---|
| `GHDR-F1` | low | fixed, tick 260 | The audit list opened by saying no audit pass had been run against this project, above the sections recording the borrowed method campaign and the auditor's own pass. It also counted them 'across the 0 perspectives that produced them', which is true under this workspace's taxonomy, where a perspective is a named lens and this project has had none, and reads as nonsense next to a double figure count. The header now says what produced the findings, and counts those. Found by the auditor here and on `evalkit`, then swept to `promptcost` and `retrievalbench`: four audit lists carried the sentence and no other one does. |
| `GCNT-F1` | low | fixed, tick 262 | The header said 13 findings, 12 closed, 1 open and the rows under it were 18, 16 closed and 2 open, and the section counts were out as well. Every count here was prose nobody read: `check-audit-status` matched each row to the queue and never looked at the sentence above them. Found by the auditor across six published lists at once, none of which agreed with itself. The gate computes every count from the rows it stands over now, and fails on a header off by one, a section count off by one, and a row moved between sections. |
