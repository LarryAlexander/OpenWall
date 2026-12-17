import { ArrowRight, Bell, CalendarDays, Check, Clock3, HandHelping, ListChecks, Star, StickyNote } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { deriveAttentionItems, visibleAttentionItems } from "./attention";
import { formatDate } from "./date";
import { rewardBalance } from "./rewards";
import { TaskWorkflow } from "./TaskWorkflow";
import type { TaskAction } from "./taskWorkflowState";
import type { AttentionItem, HouseholdSnapshot, HouseholdTask } from "./types";
import "./kitchenPinboard.css";

type Destination = "inbox" | "calendar" | "lists" | "rewards";
type Tile = { label: string; title: string; detail?: string; icon: LucideIcon; destination?: Destination };

const reasonLabels: Partial<Record<AttentionItem["reason"], string>> = {
  "task-help": "I need help",
  "task-ready": "Ready to continue",
  "task-review": "Ready to check",
  "parent-request": "Needs a grown-up",
  "approval-needed": "Rewards",
};

function kitchenTiles(snapshot: HouseholdSnapshot, now: Date, focus: AttentionItem | undefined, filterId?: string | null): Tile[] {
  const today = formatDate(now, "yyyy-MM-dd");
  const belongs = (ids: string[]) => !filterId || !ids.length || ids.includes(filterId);
  const tasks = snapshot.tasks.filter((task) => task.id !== focus?.sourceId && belongs(task.assigneeIds));
  const tiles: Tile[] = [];
  const added = new Set<string>();
  const attention = visibleAttentionItems(deriveAttentionItems(snapshot, now), snapshot.attentionStates);
  for (const item of attention) {
    const label = reasonLabels[item.reason];
    if (!label || added.has(label) || item.id === focus?.id || !belongs(item.memberIds)) continue;
    const task = snapshot.tasks.find(({ id }) => id === item.sourceId);
    tiles.push({
      label,
      title: item.title,
      detail: item.reason === "task-review" && task?.completedAt ? `Reported ${formatDate(new Date(task.completedAt), "MMM d · h:mm a")}` : item.summary,
      icon: item.reason === "task-help" ? HandHelping : item.reason === "task-ready" ? Clock3 : Bell,
      destination: item.sourceType === "reward" ? "rewards" : "inbox",
    });
    added.add(label);
  }
  const waiting = tasks.flatMap((task) => {
    const handoff = task.handoff;
    return !task.completedAt && handoff?.kind === "wait" && Date.parse(handoff.until) > +now
      ? [{ title: task.title, until: handoff.until }] : [];
  }).sort((a, b) => Date.parse(a.until) - Date.parse(b.until))[0];
  if (waiting) tiles.push({
    label: "Waiting", title: waiting.title,
    detail: formatDate(new Date(waiting.until), "MMM d · h:mm a"), icon: Clock3, destination: "lists",
  });
  const nextTask = tasks.find((task) => !task.completedAt && !task.parentRequest && !task.handoff && (!task.dueDate || task.dueDate <= today));
  if (nextTask) tiles.push({ label: "To do", title: nextTask.title, icon: ListChecks, destination: "lists" });

  const nextEvent = snapshot.scheduleItems.filter((event) => event.id !== focus?.sourceId && belongs(event.memberIds) && +new Date(event.startsAt) > +now)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];
  if (nextEvent) tiles.push({
    label: "Coming up", title: nextEvent.title,
    detail: formatDate(new Date(nextEvent.startsAt), nextEvent.allDay ? "MMM d" : "MMM d · h:mm a"),
    icon: CalendarDays, destination: "calendar",
  });
  const note = snapshot.boardWidgets?.find((widget) => widget.type === "note" && widget.text?.trim());
  if (note?.text) tiles.push({ label: "Family note", title: note.text, icon: StickyNote });

  const member = snapshot.members.find((candidate) => candidate.id === filterId);
  if (!added.has("Rewards") && (member || snapshot.rewardDefinitions?.some((reward) => reward.active))) {
    const total = member ? rewardBalance(member.id, snapshot.tasks, snapshot.rewards ?? []) : undefined;
    tiles.push({ label: "Rewards", title: total === undefined ? "Family rewards" : `${total} ${total === 1 ? "Star" : "Stars"}`, icon: Star, destination: "rewards" });
  }
  const done = tasks.filter((task) => task.completedAt && (!task.needsParentCheck || task.verifiedAt) && formatDate(new Date(task.completedAt), "yyyy-MM-dd") === today)
    .sort((a, b) => Date.parse(b.completedAt!) - Date.parse(a.completedAt!))[0];
  if (done) tiles.push({ label: "Done", title: done.title, icon: Check });

  return tiles.slice(0, 6);
}

export function KitchenPinboard({
  snapshot, now, focusItem, focusTask, filterId, onTaskAction, onComplete, onView, parentUnlocked,
}: {
  snapshot: HouseholdSnapshot;
  now: Date;
  focusItem?: AttentionItem;
  focusTask?: HouseholdTask;
  filterId?: string | null;
  onTaskAction: (task: HouseholdTask, action: TaskAction) => void;
  onComplete: (task: HouseholdTask) => void;
  onView: (view: Destination) => void;
  parentUnlocked: boolean;
}) {
  const tiles = kitchenTiles(snapshot, now, focusItem, filterId);
  const focusDestination = focusItem?.sourceType === "schedule" ? "calendar" : focusItem?.sourceType === "reward" ? "rewards" : "inbox";
  return (
    <div className="kitchen-pinboard" aria-label="Kitchen pinboard">
      <section className="kitchen-note kitchen-note-lead pinboard-focus" aria-labelledby="pinboard-focus-title">
        <p className="kitchen-note-label">{(focusItem && reasonLabels[focusItem.reason]) || "Needs attention"}</p>
        <h2 id="pinboard-focus-title">{focusItem?.title ?? "Nothing urgent right now"}</h2>
        {focusItem && focusItem.reason !== "task-help" && focusItem.reason !== "task-ready" && <p>{focusItem.summary}</p>}
        {focusTask ? <TaskWorkflow key={focusTask.id} task={focusTask} members={snapshot.members} now={now} onAction={onTaskAction} onComplete={onComplete} parentUnlocked={parentUnlocked} compact />
          : focusItem && <button type="button" className="secondary-button" onClick={() => onView(focusDestination)}>Open {focusDestination}</button>}
      </section>
      {tiles.map(({ label, title, detail, icon: Icon, destination }) => {
        const body = <>
          <span className="kitchen-note-label"><Icon aria-hidden="true" size={16} />{label}</span>
          <strong>{title}</strong>
          {detail && <small>{detail}</small>}
        </>;
        return destination
          ? <button key={label} type="button" className="kitchen-note kitchen-note-link" onClick={() => onView(destination)}>{body}<ArrowRight className="kitchen-note-arrow" aria-hidden="true" size={17} /></button>
          : <div key={label} className="kitchen-note">{body}</div>;
      })}
    </div>
  );
}
