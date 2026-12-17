import { afterEach, describe, expect, it } from "vitest";
import { DexieOpenWallRepository } from "./db";
import { createSampleHousehold } from "./sample";
import Dexie, { type EntityTable } from "dexie";
import type { Household, HouseholdMember, HouseholdTask, ScheduleItem, HistoryEntry, RewardLedgerEntry, Routine, PhotoAsset, BoardLayout, HouseholdList, HouseholdListItem, MealPlan, RoutineOccurrence, AttentionState } from "./types";

class TestDatabase extends Dexie {
  households!: EntityTable<Household, "id">;
  members!: EntityTable<HouseholdMember, "id">;
  scheduleItems!: EntityTable<ScheduleItem, "id">;
  tasks!: EntityTable<HouseholdTask, "id">;
  routines!: EntityTable<Routine, "id">;
  history!: EntityTable<HistoryEntry, "id">;
  rewards!: EntityTable<RewardLedgerEntry, "id">;
  photos!: EntityTable<PhotoAsset, "id">;
  boardLayouts!: EntityTable<BoardLayout, "id">;
  lists!: EntityTable<HouseholdList, "id">;
  listItems!: EntityTable<HouseholdListItem, "id">;
  mealPlans!: EntityTable<MealPlan, "id">;
  routineOccurrences!: EntityTable<RoutineOccurrence, "id">;
  attentionStates!: EntityTable<AttentionState, "id">;
  constructor() {
    super(`openwall-test-${crypto.randomUUID()}`);
    this.version(1).stores({
      households: "id, updatedAt",
      members: "id, householdId, sortOrder",
      scheduleItems: "id, householdId, startsAt, *memberIds",
      tasks: "id, householdId, dueDate, completedAt, *assigneeIds",
      routines: "id, householdId, frequency",
      history: "id, householdId, occurredAt, entityType",
      rewards: "id, householdId, memberId, createdAt",
      photos: "id, householdId, createdAt",
      boardLayouts: "id, householdId, updatedAt",
      lists: "id, householdId, kind, updatedAt",
      listItems: "id, householdId, listId, sortOrder, completedAt",
      mealPlans: "id, householdId, date, status, updatedAt",
      routineOccurrences: "id, householdId, routineId, occurrenceDate, status, *assigneeIds",
      attentionStates: "id, householdId, sourceType, sourceId, updatedAt",
    });
  }
}

const databases: TestDatabase[] = [];
afterEach(async () => Promise.all(databases.map((database) => database.delete())));

describe("DexieOpenWallRepository", () => {
  it("persists and reloads a complete household", async () => {
    const database = new TestDatabase();
    databases.push(database);
    const repository = new DexieOpenWallRepository(database as never);
    const sample = createSampleHousehold();
    await repository.replace(sample);
    const loaded = await repository.load();
    expect(loaded?.household).toEqual(sample.household);
    expect(loaded?.members).toEqual(sample.members);
    expect(loaded?.scheduleItems).toEqual(sample.scheduleItems);
    expect([...(loaded?.tasks ?? [])].sort((a, b) => a.id.localeCompare(b.id))).toEqual(
      [...sample.tasks].sort((a, b) => a.id.localeCompare(b.id)),
    );
  });

  it("toggles task completion without changing other data", async () => {
    const database = new TestDatabase();
    databases.push(database);
    const repository = new DexieOpenWallRepository(database as never);
    const sample = createSampleHousehold();
    await repository.replace(sample);
    const updated = { ...sample.tasks[0], completedAt: new Date().toISOString() };
    await repository.saveTask(updated);
    const loaded = await repository.load();
    expect(loaded?.tasks.find((task) => task.id === updated.id)?.completedAt).toBe(
      updated.completedAt,
    );
    expect(loaded?.scheduleItems).toHaveLength(sample.scheduleItems.length);
  });

  it("rolls back every table when a later write in an atomic mutation fails", async () => {
    const database = new TestDatabase();
    databases.push(database);
    const repository = new DexieOpenWallRepository(database as never);
    const sample = createSampleHousehold();
    await repository.replace(sample);
    const historyEntry: HistoryEntry = {
      id: crypto.randomUUID(),
      householdId: sample.household.id,
      entityId: sample.tasks[0].id,
      entityType: "task",
      action: "completed",
      occurredAt: new Date().toISOString(),
      memberIds: sample.tasks[0].assigneeIds,
      summary: "Existing history entry",
    };
    await repository.saveHistory(historyEntry);
    const originalTask = sample.tasks[0];
    const changedTask = { ...originalTask, title: "This write must roll back" };

    await expect(repository.transaction(["tasks", "history"], async () => {
      await repository.saveTask(changedTask);
      await database.history.add(historyEntry);
    })).rejects.toThrow();

    const loaded = await repository.load();
    expect(loaded?.tasks.find((task) => task.id === originalTask.id)).toEqual(originalTask);
    expect(loaded?.history).toEqual([historyEntry]);
  });

  it("persists routines and history alongside the household", async () => {
    const database = new TestDatabase();
    databases.push(database);
    const repository = new DexieOpenWallRepository(database as never);
    const sample = createSampleHousehold();
    const routine: Routine = {
      id: crypto.randomUUID(),
      householdId: sample.household.id,
      title: "Morning reset",
      assigneeIds: [sample.members[0].id],
      frequency: "daily",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await repository.replace({ ...sample, routines: [routine] });
    const entry: HistoryEntry = {
      id: crypto.randomUUID(), householdId: sample.household.id, entityId: sample.tasks[0].id,
      entityType: "task", action: "completed", occurredAt: new Date().toISOString(),
      memberIds: sample.tasks[0].assigneeIds, summary: "Completed task",
    };
    await repository.saveHistory(entry);
    const loaded = await repository.load();
    expect(loaded?.routines).toEqual([routine]);
    expect(loaded?.history).toEqual([entry]);
  });

  it("persists board layout and local photo records", async () => {
    const database = new TestDatabase();
    databases.push(database);
    const repository = new DexieOpenWallRepository(database as never);
    const sample = createSampleHousehold();
    const widgets = [{ id: "note", type: "note" as const, x: 1, y: 2, w: 20, h: 20, tilt: 0 }];
    await repository.replace({ ...sample, boardWidgets: widgets });
    const photo: PhotoAsset = { id: crypto.randomUUID(), householdId: sample.household.id, name: "family.png", mimeType: "image/png", dataUrl: "data:image/png;base64,AA==", createdAt: new Date().toISOString() };
    await repository.savePhoto(photo);
    const loaded = await repository.load();
    expect(loaded?.boardWidgets).toEqual(widgets);
    expect(loaded?.photos).toEqual([photo]);
    await repository.deletePhoto(photo.id);
    expect((await repository.load())?.photos).toEqual([]);
  });

  it("persists lists, routine occurrences, and shared attention state", async () => {
    const database = new TestDatabase();
    databases.push(database);
    const repository = new DexieOpenWallRepository(database as never);
    const sample = createSampleHousehold();
    const now = new Date().toISOString();
    const list: HouseholdList = { id: crypto.randomUUID(), householdId: sample.household.id, title: "Packing", kind: "packing", memberIds: [], createdAt: now, updatedAt: now };
    const listItem: HouseholdListItem = { id: crypto.randomUUID(), listId: list.id, householdId: sample.household.id, title: "Water bottle", sortOrder: 0, createdAt: now, updatedAt: now };
    const routine: RoutineOccurrence = { id: crypto.randomUUID(), householdId: sample.household.id, routineId: "routine-1", occurrenceDate: now.slice(0, 10), status: "pending", assigneeIds: [sample.members[0].id], updatedAt: now };
    const attention: AttentionState = { id: crypto.randomUUID(), householdId: sample.household.id, sourceType: "task", sourceId: sample.tasks[0].id, acknowledgedAt: now, updatedAt: now };
    await repository.replace({ ...sample, lists: [list], listItems: [listItem], routineOccurrences: [routine], attentionStates: [attention] });
    const loaded = await repository.load();
    expect(loaded?.lists).toEqual([list]);
    expect(loaded?.listItems).toEqual([listItem]);
    expect(loaded?.routineOccurrences).toEqual([routine]);
    expect(loaded?.attentionStates).toEqual([attention]);
  });

  it("persists meal plans and their grocery links", async () => {
    const database = new TestDatabase();
    databases.push(database);
    const repository = new DexieOpenWallRepository(database as never);
    const sample = createSampleHousehold();
    const now = new Date().toISOString();
    const list: HouseholdList = { id: crypto.randomUUID(), householdId: sample.household.id, title: "Groceries", kind: "grocery", memberIds: [], createdAt: now, updatedAt: now };
    const meal: MealPlan = { id: crypto.randomUUID(), householdId: sample.household.id, date: now.slice(0, 10), name: "Tacos", servingTime: "18:30", ingredientTitles: ["Tortillas", "Beans"], status: "planned", createdAt: now, updatedAt: now };
    const item: HouseholdListItem = { id: crypto.randomUUID(), listId: list.id, householdId: sample.household.id, title: "Tortillas", sourceMealId: meal.id, sortOrder: 0, createdAt: now, updatedAt: now };
    await repository.replace({ ...sample, lists: [list], listItems: [item], mealPlans: [meal] });
    const loaded = await repository.load();
    expect(loaded?.mealPlans).toEqual([meal]);
    expect(loaded?.listItems?.[0].sourceMealId).toBe(meal.id);
  });
});
