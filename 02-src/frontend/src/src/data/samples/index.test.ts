import { loadSample, samples } from ".";

it.each(samples.map((s) => [s.slug, s] as const))("the front page repeats what the %s report says", async (slug, sample) => {
  const { report } = (await loadSample(slug))!;
  expect(report.machine).toBe(sample.machine);
  expect(report.plan!.headline).toBe(sample.headline);
  expect(report.plan!.tests[0].name).toBe(sample.firstTest);
  expect(report.plan!.money).toEqual({ total: sample.total, supported: sample.total - sample.hold, hold: sample.hold });
  expect(report.plan!.quote.reduce((sum, line) => sum + line.amount!, 0)).toBe(sample.total);
  expect(report.plan!.safety).not.toBe("");
  expect(JSON.stringify(report)).not.toMatch(/https?:|www\./);
});
