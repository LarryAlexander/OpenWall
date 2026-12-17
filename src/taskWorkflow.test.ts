import { describe, expect, it } from "vitest";
import { deriveAttentionItems } from "./attention";
import { parseBackup, serializeBackup } from "./backup";
import { createSampleHousehold } from "./sample";
import { taskWorkflowLabel } from "./taskWorkflowState";

describe("pinboard chore workflow", () => {
  const now = new Date("2026-12-16T18:00:00.000Z");

  it("keeps paused chores quiet until the next step is due", () => {
    const snapshot = createSampleHousehold();
    const task = snapshot.tasks[0];
    task.handoff = { kind: "wait", until: new Date(+now + 60_000).toISOString(), note: "Move the laundry" };
    expect(deriveAttentionItems(snapshot, now).find((item) => item.sourceId === task.id)).toBeUndefined();
    const later = new Date(+now + 60_001);
    expect(deriveAttentionItems(snapshot, later).find((item) => item.sourceId === task.id))
      .toMatchObject({ reason: "task-ready", summary: "Move the laundry" });
    expect(taskWorkflowLabel(task, later)).toBe("Ready for the next step");
  });

  it("does not equate reported completion with parent verification", () => {
    const snapshot = createSampleHousehold();
    const task = snapshot.tasks[0];
    task.completedAt = now.toISOString();
    task.needsParentCheck = true;
    expect(deriveAttentionItems(snapshot, now).find((item) => item.sourceId === task.id)?.reason).toBe("task-review");
    task.verifiedAt = new Date(+now + 1000).toISOString();
    expect(deriveAttentionItems(snapshot, now).find((item) => item.sourceId === task.id)).toBeUndefined();
    expect(taskWorkflowLabel(task, now)).toBe("Parent verified");
  });

  it("retains instructions, handoffs, and adult requests through local backup", () => {
    const snapshot = createSampleHousehold();
    const [chore, request] = snapshot.tasks;
    chore.instructions = "Set out plates, forks, and cups.";
    chore.handoff = { kind: "help", note: "The cupboard is jammed" };
    request.parentRequest = { requestedBy: snapshot.members[0].id };
    expect(deriveAttentionItems(snapshot, now)[0].reason).toBe("task-help");
    expect(taskWorkflowLabel(request, now)).toBe("Needs a grown-up");
    request.parentRequest.acceptedAt = now.toISOString();
    expect(taskWorkflowLabel(request, now)).toBe("Grown-up accepted");
    expect(request.completedAt).toBeUndefined();
    expect(parseBackup(serializeBackup(snapshot)).tasks).toEqual(snapshot.tasks);
  });
});
