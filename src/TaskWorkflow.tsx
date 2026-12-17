import { useState } from "react";
import { formatDate } from "./date";
import type { HouseholdMember, HouseholdTask } from "./types";

import { taskWorkflowLabel, type TaskAction } from "./taskWorkflowState";

export function TaskWorkflow({
  task, members, now, onAction, onComplete, parentUnlocked, compact = false,
}: {
  task: HouseholdTask;
  members: HouseholdMember[];
  now: Date;
  onAction: (task: HouseholdTask, action: TaskAction) => void;
  onComplete: (task: HouseholdTask) => void;
  parentUnlocked: boolean;
  compact?: boolean;
}) {
  const [form, setForm] = useState<"help" | "wait" | "take" | null>(null);
  const [note, setNote] = useState("");
  const [minutes, setMinutes] = useState("30");
  const [memberId, setMemberId] = useState("");
  const review = Boolean(task.completedAt && task.needsParentCheck && !task.verifiedAt);
  const status = taskWorkflowLabel(task, now);
  const handoff = !task.completedAt ? task.handoff : undefined;
  return (
    <div className="task-workflow">
      {!compact && <p className="task-status">{status}</p>}
      {task.parentRequest && <p>Requested by {members.find((member) => member.id === task.parentRequest?.requestedBy)?.name ?? "a household member"}.</p>}
      {task.instructions && !task.completedAt && <p className="task-instructions">{task.instructions}</p>}
      {task.completedAt && <small>Reported done at {formatDate(new Date(task.completedAt), "MMM d · h:mm a")}{task.verifiedAt && <> · Verified at {formatDate(new Date(task.verifiedAt), "MMM d · h:mm a")}</>}</small>}
      {handoff?.kind === "help" && <p>{handoff.note || "Someone asked for help."}</p>}
      {handoff?.kind === "wait" && <p>{handoff.note || "Continue the chore"} · {formatDate(new Date(handoff.until), "MMM d · h:mm a")}</p>}
      {handoff?.kind === "take" && <p>{members.find((member) => member.id === handoff.memberId)?.name ?? "A household member"} took over.</p>}
      <div className="task-workflow-actions">
        {!task.completedAt && task.parentRequest && !task.parentRequest.acceptedAt && <button type="button" className="primary-button" onClick={() => onAction(task, { kind: "accept" })}>{parentUnlocked ? "I’ll handle it" : "Unlock to accept"}</button>}
        {!task.completedAt && (!task.parentRequest || task.parentRequest.acceptedAt) && <button type="button" className="primary-button" onClick={() => onComplete(task)} aria-label={`Complete ${task.title}`}>Done</button>}
        {review && <button type="button" className="primary-button" onClick={() => onAction(task, { kind: "verify" })}>{parentUnlocked ? "Confirm chore" : "Unlock to review"}</button>}
        {task.completedAt && <button type="button" className="secondary-button" onClick={() => onAction(task, { kind: "reopen" })} aria-label={task.needsParentCheck ? undefined : `Mark incomplete ${task.title}`}>{task.needsParentCheck ? "Still needs doing" : "Undo"}</button>}
      </div>
      {!task.completedAt && !task.parentRequest && <details>
        <summary>More actions</summary>
        <div className="task-workflow-actions">
          <button className="secondary-button" type="button" onClick={() => { setNote(""); setForm("help"); }}>I need help</button>
          <button className="secondary-button" type="button" onClick={() => { setNote(""); setForm("wait"); }}>Wait until later</button>
          {members.length > 0 && <button className="secondary-button" type="button" onClick={() => setForm("take")}>I’ll take it</button>}
          {handoff && <button className="secondary-button" type="button" onClick={() => onAction(task, { kind: "resume" })}>Clear handoff</button>}
        </div>
        {form && <form className="task-workflow-form" onSubmit={(event) => {
          event.preventDefault();
          if (form === "take") {
            if (!memberId) return;
            onAction(task, { kind: "take", memberId });
          } else if (form === "help") {
            onAction(task, { kind: "help", note: note.trim() });
          } else {
            const duration = Number(minutes);
            if (!Number.isInteger(duration) || duration < 1 || duration > 1440) return;
            onAction(task, { kind: "wait", note: note.trim(), until: new Date(Date.now() + duration * 60_000).toISOString() });
          }
          setForm(null);
        }}>
          {form === "wait" && <label>Show again in minutes<input required type="number" min={1} max={1440} value={minutes} onChange={(event) => setMinutes(event.target.value)} /></label>}
          {form !== "take" && <label>{form === "help" ? "What’s blocking you? (optional)" : "What should happen next? (optional)"}<input maxLength={280} value={note} onChange={(event) => setNote(event.target.value)} /></label>}
          {form === "take" && <label>Who’s taking over?<select required value={memberId} onChange={(event) => setMemberId(event.target.value)}><option value="">Choose a person</option>{members.map((member) => <option value={member.id} key={member.id}>{member.name}</option>)}</select></label>}
          <button className="primary-button" type="submit">{form === "help" ? "Ask for help" : form === "wait" ? "Set reminder" : "Confirm handoff"}</button>
          <button className="secondary-button" type="button" onClick={() => setForm(null)}>Cancel</button>
        </form>}
      </details>}
    </div>
  );
}
