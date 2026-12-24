/**
 * The points the chart plots, held to the drill they claim to come from.
 *
 *   npm run check:samples
 *
 * `src/main.ts` draws one dot per request: `for (const [at, took] of samples)`,
 * `at` across the x axis and `took` up the y. Those pairs are committed in
 * `drill.json` and nothing in this repository asked whether they are possible.
 *
 * A mutation campaign on 2026-12-22 is what asked. Changing
 * `samples.push([t0 - origin, took])` to `t0 + origin` in `src/lib/harness.mjs`
 * survived every gate: every timestamp would become about twice the Unix epoch
 * in milliseconds, the chart would be a vertical line at the right edge, and
 * `npm run check` had nothing to say about it. It survived for a reason worth
 * stating plainly rather than filing as a hole: `check:harness` runs the live
 * harness and asserts its **shapes**, deliberately and correctly, because a
 * load measurement is noisy and pinning six figures to it would be a gate that
 * fails on a busy afternoon. And the committed samples only change when
 * `npm run drill` is run, which this campaign cannot do once per mutant and
 * could not compare if it did.
 *
 * So this gate holds the committed data instead, which is the half a reader
 * sees. Everything here is derived from `drill.json`'s own parameters, so it
 * cannot drift from the drill it describes:
 *
 *   inside        every `at` is within the drill's duration
 *   positive      every `took` is at least the server's own base latency
 *   bounded       no `took` exceeds a stall plus the base, with slack
 *   dispatched    the open loop has about rate times duration samples
 *   spacing       the open loop's dispatches, in order, are exactly one gap apart
 *
 * `inside` is the one the campaign asked for. `ordered` is there because the
 * mutant that hung this tool for thirty minutes, `start + i * gap` to
 * `start - i * gap`, makes a schedule that walks backwards from zero, and a
 * schedule that never terminates is only one edit away from one that does and
 * is wrong.
 */
import { readFileSync } from 'node:fs'
import { percentile } from '../src/lib/harness.mjs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const data = JSON.parse(readFileSync(resolve(root, 'src/generated/drill.json'), 'utf8'))
const { baseMs, stallMs, ratePerSecond, durationMs } = data.drill

let failed = 0
const fail = (what, detail) => {
  failed++
  console.error(`FAIL  ${what}`)
  if (detail) console.error(`      ${detail}`)
}

/*
 * How much a real measurement may exceed a stall before it stops being one.
 *
 * A request that arrives at the start of a 400 ms stall waits the stall and
 * then takes the base latency, so `stallMs + baseMs` is the floor of the
 * ceiling. The queue behind it, the event loop and the operating system add
 * the rest, and the committed run's worst is 438 ms against 405 ms of
 * arithmetic. A quarter of a stall is the allowance, which is wide enough that
 * only nonsense fails and narrow enough that the epoch cannot hide in it.
 */
const SLACK = stallMs / 4
const ceiling = stallMs + baseMs + SLACK

for (const [arm, samples] of Object.entries(data.shown.samples)) {
  if (!Array.isArray(samples) || samples.length === 0) {
    fail(`the ${arm} loop committed no samples`, 'the chart draws one dot per request and would be empty')
    continue
  }

  const outside = samples.filter(([at]) => !Number.isFinite(at) || at < 0 || at > durationMs)
  if (outside.length > 0) {
    const worst = outside.reduce((a, b) => (Math.abs(b[0]) > Math.abs(a[0]) ? b : a))
    fail(
      `${outside.length} of the ${arm} loop's ${samples.length} samples fall outside the ${durationMs}ms drill`,
      `the furthest is at ${worst[0]}, and the chart puts that dot ${worst[0] > durationMs ? 'past the right edge' : 'left of the start'}`,
    )
  }

  const tooFast = samples.filter(([, took]) => !Number.isFinite(took) || took < baseMs)
  if (tooFast.length > 0) {
    fail(
      `${tooFast.length} of the ${arm} loop's samples answer faster than the server can`,
      `the server's own base latency is ${baseMs}ms and the quickest here is ${Math.min(...tooFast.map((s) => s[1]))}ms`,
    )
  }

  const tooSlow = samples.filter(([, took]) => took > ceiling)
  if (tooSlow.length > 0) {
    fail(
      `${tooSlow.length} of the ${arm} loop's samples take longer than a stall allows`,
      `a stall is ${stallMs}ms and the base is ${baseMs}ms, so ${Math.round(ceiling)}ms is the ceiling with a quarter stall of slack; the slowest here is ${Math.max(...tooSlow.map((s) => s[1]))}ms`,
    )
  }

  if (arm === 'open') {
    /* The open loop sends on a clock, so its count is the schedule and not a result. */
    const due = Math.round((durationMs / 1000) * ratePerSecond)
    if (Math.abs(samples.length - due) > due * 0.02) {
      fail(
        `the open loop committed ${samples.length} samples and its schedule has ${due}`,
        `${ratePerSecond} per second for ${durationMs}ms is the definition of an open loop, and a count this far off means it waited for answers`,
      )
    }
    /*
     * The schedule is a clock, so its times are evenly spaced.
     *
     * Sorted, not as stored. The first version of this check asserted the
     * stored array was already in order and failed on the committed data four
     * times, which was the property being wrong: `openLoop` pushes a sample
     * when a response arrives, so the array is in completion order and nothing
     * ever claimed otherwise. Sorted, the committed gaps are exactly 10ms, all
     * 599 of them, because dispatch is arithmetic rather than measurement.
     */
    const gap = 1000 / ratePerSecond
    const sorted = samples.map(([at]) => at).sort((a, b) => a - b)
    const gaps = sorted.slice(1).map((v, i) => v - sorted[i])
    const wrong = gaps.filter((g) => Math.abs(g - gap) > 1)
    if (wrong.length > 0) {
      fail(
        `${wrong.length} of the open loop's ${gaps.length} dispatch gaps are not ${gap}ms`,
        `at ${ratePerSecond} per second the schedule is ${gap}ms apart by arithmetic, and these run from ${Math.min(...wrong)}ms to ${Math.max(...wrong)}ms`,
      )
    }
  }
}

/*
 * And the samples are a run this drill actually recorded, not a plausible set.
 *
 * D24-G1, the auditor on 2026-12-24: GWMUT-F1 was only half closed. Every data
 * gate here stayed green with the open loop's points halved, with 25 of the 165
 * closed points dropped while the caption still said 165 requests, and with
 * both loops flat and no stall in either. Each of those is a shape this drill
 * could have produced, which is all the properties above ask.
 *
 * What pins it is `runs`, which records what each of the ten repeats measured.
 * The samples on the chart have to reproduce one of those rows exactly, through
 * the same `percentile` the harness used, and the caption's request count has
 * to be the number of points there are. Nothing shaped like a drill passes
 * that; only the drill does.
 */
{
  const shown = data.shown
  for (const arm of ['closed', 'open']) {
    const said = shown[`${arm}Requests`]
    const have = shown.samples[arm].length
    if (said !== have) {
      fail(
        `the caption says ${said} ${arm} requests and the chart plots ${have} points`,
        'The count a reader is given and the points they can count are the same number.',
      )
    }
  }

  const took = (arm) => shown.samples[arm].map(([, ms]) => ms)
  const closedP95 = percentile(took('closed'), 95)
  const openP95 = percentile(took('open'), 95)
  const ratio = closedP95 === null || closedP95 === 0 ? null : Number((openP95 / closedP95).toFixed(1))
  const matches = (data.runs ?? []).filter(
    (r) =>
      r.closedRequests === shown.samples.closed.length &&
      r.closedP95 === closedP95 &&
      r.openP95 === openP95 &&
      r.p95Ratio === ratio,
  )
  if (matches.length === 0) {
    fail(
      `the plotted samples give ${shown.samples.closed.length} closed requests, p95 ${closedP95} and ${openP95}, ratio ${ratio}, and no row in runs says that`,
      `runs holds ${(data.runs ?? []).map((r) => `${r.closedRequests}, ${r.closedP95}, ${r.openP95}, ${r.p95Ratio}`).join(' | ')}`,
    )
  } else {
    console.log(
      `  ok      the plotted samples reproduce a recorded run exactly: ${shown.samples.closed.length} closed requests, p95 ${closedP95} against ${openP95}, ratio ${ratio}`,
    )
  }
}

if (failed > 0) {
  console.error('\nThe chart is drawn from these pairs. A pair the drill could not have produced is a drawing, not a measurement.')
  process.exit(1)
}

const counts = Object.entries(data.shown.samples)
  .map(([arm, s]) => `${s.length} ${arm}`)
  .join(', ')
console.log(`  ok      ${counts} samples all inside ${durationMs}ms and between ${baseMs}ms and ${Math.round(ceiling)}ms`)
console.log('samples: every point the chart plots is one this drill could have produced')
