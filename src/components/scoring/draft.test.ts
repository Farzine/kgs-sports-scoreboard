import { beforeEach, expect, it, vi } from "vitest";
import type { ActionResult } from "@/server/action";
import { Draft } from "./draft";

beforeEach(() => {
  vi.useFakeTimers();
});

const saved = (version: number): ActionResult<{ version: number }> => ({
  ok: true,
  data: { version },
});

it("saves once after several quick taps", async () => {
  const save = vi.fn(async (_: number, version: number) => saved(version + 1));
  const draft = new Draft<number>(0, 4, save, () => null);
  draft.change(1);
  draft.change(2);
  draft.change(3);
  await vi.advanceTimersByTimeAsync(1000);
  expect(save.mock.calls).toEqual([[3, 4]]);
  expect(draft.get()).toMatchObject({ value: 3, version: 5, state: "saved" });
});

it("sends a change made during a save with the new version", async () => {
  let answer!: (result: ActionResult<{ version: number }>) => void;
  const save = vi
    .fn<
      (
        value: number,
        version: number,
      ) => Promise<ActionResult<{ version: number }>>
    >()
    .mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)))
    .mockImplementation(async (_, version) => saved(version + 1));
  const draft = new Draft<number>(0, 0, save, () => null);
  draft.change(1);
  const done = draft.flush();
  draft.change(2);
  answer(saved(1));
  expect(await done).toBe(true);
  expect(save.mock.calls).toEqual([
    [1, 0],
    [2, 1],
  ]);
});

it("keeps unsaved work when newer data arrives", () => {
  const draft = new Draft<string>("mine", 1, vi.fn(), () => null);
  draft.receive("theirs", 2);
  expect(draft.get().value).toBe("theirs");
  draft.change("typing");
  draft.receive("theirs again", 3);
  expect(draft.get().value).toBe("typing");
});

it("holds back an impossible score and says why", async () => {
  const save = vi.fn();
  const draft = new Draft<number>(0, 0, save, (value) =>
    value > 11 ? "Not possible" : null,
  );
  draft.change(12);
  expect(await draft.flush()).toBe(false);
  expect(save).not.toHaveBeenCalled();
  expect(draft.get()).toMatchObject({ value: 12, message: "Not possible" });
});

it("stops at a conflict and tries again after a lost connection", async () => {
  const conflict = new Draft<number>(
    0,
    0,
    async () => ({ ok: false, code: "conflict", message: "", details: [] }),
    () => null,
  );
  conflict.change(1);
  expect(await conflict.flush()).toBe(false);
  expect(conflict.get().state).toBe("stale");

  const save = vi
    .fn<() => Promise<ActionResult<{ version: number }>>>()
    .mockRejectedValueOnce(new Error("Failed to fetch"))
    .mockResolvedValue(saved(1));
  const offline = new Draft<number>(0, 0, save, () => null);
  offline.change(1);
  expect(await offline.flush()).toBe(false);
  expect(offline.get().state).toBe("failed");
  await vi.advanceTimersByTimeAsync(6000);
  expect(offline.get().state).toBe("saved");
});

it("shows a reset score, but not an older page that arrives late", () => {
  const draft = new Draft<string>("60", 7, vi.fn(), () => null);
  draft.receive("", 0, 6);
  expect(draft.get().value).toBe("60");
  draft.receive("", 0, 8);
  expect(draft.get()).toMatchObject({ value: "", version: 0 });
});
