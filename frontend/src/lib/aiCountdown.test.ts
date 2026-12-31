import assert from "node:assert/strict";
import { test } from "node:test";

import { COUNTDOWN_MS, countdown, currentCountdown } from "./aiCountdown.ts";

test("the AI starts only once the countdown is over", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let started = false;
  const launch = countdown().then(() => (started = true));
  t.mock.timers.tick(COUNTDOWN_MS - 1);
  await Promise.resolve();
  assert.equal(started, false);
  t.mock.timers.tick(1);
  await launch;
  assert.equal(started, true);
  assert.equal(currentCountdown(), null);
});

test("cancelled, it never starts and has nothing to report; a second launch waits its turn", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let started = false;
  const launch = countdown().then(() => (started = true));
  await assert.rejects(countdown(), /déjà démarrer/);
  currentCountdown()?.cancel();
  await assert.rejects(launch, { message: "" });
  t.mock.timers.tick(COUNTDOWN_MS);
  assert.equal(started, false);
  assert.equal(currentCountdown(), null);
});
