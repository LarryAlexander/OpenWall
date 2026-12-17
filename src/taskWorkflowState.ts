import type { HouseholdTask } from "./types";

export type TaskAction =
  | { kind: "help"; note: string }
  | { kind: "wait"; until: string; note: string }
  | { kind: "take"; memberId: string }
  | { kind: "verify" | "reopen" | "resume" | "accept" };

export function taskWorkflowLabel(task: HouseholdTask, now: Date) {
  if (task.verifiedAt) return "Parent verified";
  if (task.completedAt) return task.needsParentCheck ? "Ready for a parent check" : "Done";
  if (task.handoff?.kind === "help") return "Needs help";
  if (task.handoff?.kind === "wait") return Date.parse(task.handoff.until) > +now ? "Waiting" : "Ready for the next step";
  if (task.handoff?.kind === "take") return "Taken over";
  if (task.parentRequest) return task.parentRequest.acceptedAt ? "Grown-up accepted" : "Needs a grown-up";
  return "To do";
}
