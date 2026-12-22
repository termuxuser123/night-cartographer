import { describe, expect, it } from "vitest";
import { openJobQueue, submitJob } from "../jobs/queue.js";
import { heartbeatIntervalMs, startHeartbeat, type HeartbeatTimers } from "./heartbeat.js";

function manualTimers() {
  let callback: (() => void) | undefined;
  let cleared = 0;
  const timers: HeartbeatTimers = {
    setInterval: (cb) => {
      callback = cb;
      return "handle";
    },
    clearInterval: () => void cleared++,
  };
  return { timers, tick: () => callback?.(), cleared: () => cleared };
}

function leasedQueue() {
  let now = 1_000;
  const queue = openJobQueue({ now: () => now, leaseVisibilityMs: 100 });
  submitJob(queue, { type: "t", repo: "r", payload: {}, step_id: "job-1" });
  const lease = queue.lease("w");
  if (lease === undefined) throw new Error("no lease");
  return { queue, leaseId: lease.leaseId, advance: (ms: number) => void (now += ms) };
}

describe("heartbeatIntervalMs", () => {
  it("is a third of the lease, at least 1 ms", () => {
    expect(heartbeatIntervalMs(60_000)).toBe(20_000);
    expect(heartbeatIntervalMs(1)).toBe(1);
  });
});

describe("startHeartbeat", () => {
  it("keeps a lease alive past its visibility window", () => {
    const { queue, leaseId, advance } = leasedQueue();
    const manual = manualTimers();
    const heartbeat = startHeartbeat(queue, leaseId, 30, undefined, manual.timers);
    for (let i = 0; i < 5; i++) {
      advance(80);
      manual.tick();
    }
    expect(heartbeat.lostReason).toBeUndefined();
    expect(queue.complete(leaseId).state).toBe("done");
    heartbeat.stop();
    expect(manual.cleared()).toBe(1);
  });

  it("records a lost lease and stops renewing", () => {
    const { queue, leaseId, advance } = leasedQueue();
    const manual = manualTimers();
    const messages: string[] = [];
    const heartbeat = startHeartbeat(queue, leaseId, 30, (m) => void messages.push(m), manual.timers);
    advance(500);
    manual.tick();
    expect(heartbeat.lostReason).toBeDefined();
    expect(messages[0]).toMatch(/^lease .* lost: /);
    expect(manual.cleared()).toBe(1);
  });

  it("renews on real timers by default", async () => {
    const queue = openJobQueue({ leaseVisibilityMs: 1_000 });
    submitJob(queue, { type: "t", repo: "r", payload: {}, step_id: "job-1" });
    const lease = queue.lease("w");
    const before = lease?.item.leaseExpiresAt ?? 0;
    const heartbeat = startHeartbeat(queue, lease?.leaseId ?? "", 5);
    await new Promise((resolve) => setTimeout(resolve, 30));
    heartbeat.stop();
    expect(queue.getLiveByIdempotencyKey("job-1")?.leaseExpiresAt).toBeGreaterThan(before);
  });

  it("tracks step progress separately from liveness renewals and detects stalls", () => {
    const { queue, leaseId, advance } = leasedQueue();
    const manual = manualTimers();
    let clock = 10_000;
    const heartbeat = startHeartbeat(queue, leaseId, 30, undefined, manual.timers, () => clock);

    expect(heartbeat.lastProgressAt).toBe(10_000);
    expect(heartbeat.currentStep).toBeUndefined();
    expect(heartbeat.isStalled(5_000)).toBe(false);

    // Lease renewals keep firing, but without recordProgress the step is still stalled.
    advance(80);
    manual.tick();
    clock = 15_000;
    expect(heartbeat.lostReason).toBeUndefined();
    expect(heartbeat.isStalled(5_000)).toBe(true);

    // Recording progress resets the stall clock and tracks the current step.
    heartbeat.recordProgress("gate-0");
    expect(heartbeat.lastProgressAt).toBe(15_000);
    expect(heartbeat.currentStep).toBe("gate-0");
    expect(heartbeat.isStalled(5_000)).toBe(false);

    clock = 19_999;
    expect(heartbeat.isStalled(5_000)).toBe(false);
    clock = 20_000;
    expect(heartbeat.isStalled(5_000)).toBe(true);
    heartbeat.stop();
  });

  it("reports a stall once, until progress is recorded again", () => {
    const { queue, leaseId, advance } = leasedQueue();
    const manual = manualTimers();
    let clock = 0;
    const stalls: [number, string | undefined][] = [];
    const heartbeat = startHeartbeat(queue, leaseId, 30, undefined, manual.timers, () => clock, {
      afterMs: 1_000,
      onStall: (since, step) => void stalls.push([since, step]),
    });
    heartbeat.recordProgress("gate-0");
    advance(10);
    clock = 999;
    manual.tick();
    expect(stalls).toEqual([]);
    advance(10);
    clock = 1_000;
    manual.tick();
    advance(10);
    clock = 5_000;
    manual.tick();
    expect(stalls).toEqual([[0, "gate-0"]]);
    heartbeat.recordProgress("gate-1");
    advance(10);
    clock = 5_999;
    manual.tick();
    expect(stalls).toHaveLength(1);
    advance(10);
    clock = 6_000;
    manual.tick();
    expect(stalls).toEqual([[0, "gate-0"], [5_000, "gate-1"]]);
    heartbeat.stop();
  });

  it("does not check for a stall once the lease is lost", () => {
    const { queue, leaseId, advance } = leasedQueue();
    const manual = manualTimers();
    const stalls: unknown[] = [];
    startHeartbeat(queue, leaseId, 30, undefined, manual.timers, () => 10_000, { afterMs: 1, onStall: () => void stalls.push(1) });
    advance(500);
    manual.tick();
    expect(stalls).toEqual([]);
  });
});
