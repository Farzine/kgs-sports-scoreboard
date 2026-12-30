"use client";

import { GripVertical, Minus, Plus, Trash2 } from "lucide-react";
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { arrangeGroupsAction, removeEntryAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { cn, plural } from "@/lib/utils";
import { addGroup, dropGroup } from "@/tournament/change";
import { groupName } from "@/tournament/draw";
import { useRun, type Ask } from "./run";

export const askToRemove = (name: string): Ask => ({
  title: `Remove ${name}?`,
  body: "Their matches are removed. Everyone else keeps their place and their scores.",
  action: "Remove",
  danger: true,
});

interface Place {
  group: number;
  /** Position among the others in the group. */
  index: number;
}

const MOST_GROUPS = 16;
/** Closer than this to the top or bottom of the screen, the page scrolls. */
const EDGE = 90;

/**
 * Who plays in which group. Drag by mouse or touch, use the arrow keys on a
 * handle, or choose the group from the list. Every change is saved at once.
 */
export function GroupBoard({
  competitionId,
  groups: saved,
  names,
  qualifiers,
  drawn,
  size,
  round,
  title = "Groups",
  add,
}: {
  competitionId: string;
  /** Entry ids by group, in order. */
  groups: string[][];
  names: Record<string, string>;
  /** Places that go through per group. */
  qualifiers: number;
  drawn: boolean;
  /**
   * Most entries in a group. A player who comes to a full group swaps places
   * with someone there.
   */
  size?: number;
  /** For ranked rounds, which have new groups each time. */
  round?: number;
  title?: string;
  /** Shown below a group, to add players to it. */
  add?: (group: number) => ReactNode;
}) {
  const { run, pending } = useRun();
  /** Shown instead of what is stored while changes are on their way. */
  const [draft, setDraft] = useState<string[][] | null>(null);
  const [saving, setSaving] = useState(0);
  const saves = useRef(0);
  const stored = JSON.stringify(saved);
  const [seen, setSeen] = useState(stored);
  // News from the server replaces the draft, unless a newer change is under
  // way. Dropping it any earlier would show the old groups for a moment, and
  // a quick second click would start from those.
  if (stored !== seen) {
    setSeen(stored);
    if (!saving) setDraft(null);
  }
  const groups = draft ?? saved;

  const [drag, setDrag] = useState<{ id: string; over: Place } | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const label = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const [message, setMessage] = useState("");
  const focus = useRef<string | null>(null);

  // A handle that moved to another group is a new element.
  useEffect(() => {
    if (!focus.current) return;
    document.getElementById(`handle-${focus.current}`)?.focus();
    focus.current = null;
  }, [groups]);

  async function save(next: string[][], ask?: Ask) {
    if (JSON.stringify(next) === JSON.stringify(groups)) return;
    const mine = ++saves.current;
    // With a question first, nothing changes before the answer.
    if (!ask) setDraft(next);
    setSaving((count) => count + 1);
    const result = await run(
      () => arrangeGroupsAction({ competitionId, groups: next, round }),
      { ask },
    );
    setSaving((count) => count - 1);
    if (!result?.ok && mine === saves.current) setDraft(null);
  }

  /** A player from elsewhere has to swap with someone in this group. */
  const isFull = (id: string, group: number) =>
    size !== undefined &&
    groups[group]!.length >= size &&
    !groups[group]!.includes(id);

  function move(id: string, { group, index }: Place) {
    if (isFull(id, group)) {
      const other = groups[group]!.at(index) ?? groups[group]!.at(-1)!;
      setMessage(
        `${names[id]} swapped places with ${names[other]} in group ${groupName(group)}.`,
      );
      void save(
        groups.map((members) =>
          members.map((one) => (one === id ? other : one === other ? id : one)),
        ),
      );
      return;
    }
    const next = groups.map((members) => members.filter((one) => one !== id));
    next[group]!.splice(index, 0, id);
    setMessage(
      `${names[id]} is number ${index + 1} in group ${groupName(group)}.`,
    );
    void save(next);
  }

  function remove(index: number) {
    const { length } = groups[index]!;
    return save(
      dropGroup(groups, index),
      length || index < groups.length - 1
        ? {
            title: `Delete group ${groupName(index)}?`,
            body: [
              length &&
                `${length === 1 ? "Its player moves" : `Its ${length} players move`} to the other groups. Nobody else changes groups.`,
              index < groups.length - 1 &&
                "The groups after it move up one letter.",
              drawn && "The matches are made and timed again.",
            ]
              .filter(Boolean)
              .join(" "),
            action: "Delete group",
            danger: true,
          }
        : undefined,
    );
  }

  /** The place under the pointer, or null outside the groups. */
  function placeAt(id: string): Place | null {
    const { x, y } = pointer.current;
    // Looks through the menu at the bottom of a phone.
    const target = document
      .elementsFromPoint(x, y)
      .map((element) => element.closest<HTMLElement>("[data-group]"))
      .find((element) => element && board.current?.contains(element));
    if (!target) return null;
    const rows = [...target.querySelectorAll<HTMLElement>("[data-entry]")];
    const group = Number(target.dataset.group);
    // Between two players, or on the one to swap with.
    const share = isFull(id, group) ? 1 : 0.5;
    return {
      group,
      index: rows.filter((row) => {
        const box = row.getBoundingClientRect();
        return row.dataset.entry !== id && y > box.top + box.height * share;
      }).length,
    };
  }

  function follow(id: string) {
    if (label.current)
      label.current.style.translate = `${pointer.current.x + 12}px ${pointer.current.y - 22}px`;
    const over = placeAt(id);
    if (over)
      setDrag((now) =>
        now && (now.over.group !== over.group || now.over.index !== over.index)
          ? { id, over }
          : now,
      );
  }

  // Groups below the screen are reached by holding the player near its edge.
  const dragged = drag?.id;
  const scrolled = useEffectEvent(follow);
  useEffect(() => {
    if (!dragged) return;
    let frame = requestAnimationFrame(function scroll() {
      const { y } = pointer.current;
      const by = y < EDGE ? -10 : y > window.innerHeight - EDGE ? 10 : 0;
      if (by) {
        window.scrollBy({ top: by, behavior: "instant" });
        scrolled(dragged);
      }
      frame = requestAnimationFrame(scroll);
    });
    const cancel = (event: globalThis.KeyboardEvent) =>
      event.key === "Escape" && setDrag(null);
    window.addEventListener("keydown", cancel);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", cancel);
    };
  }, [dragged]);

  const handle = (id: string, at: Place) => ({
    onPointerDown(event: PointerEvent<HTMLButtonElement>) {
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      pointer.current = { x: event.clientX, y: event.clientY };
      setDrag({ id, over: at });
    },
    onPointerMove(event: PointerEvent) {
      if (!drag) return;
      pointer.current = { x: event.clientX, y: event.clientY };
      follow(id);
    },
    onPointerUp(event: PointerEvent) {
      pointer.current = { x: event.clientX, y: event.clientY };
      if (drag) move(id, placeAt(id) ?? drag.over);
      setDrag(null);
    },
    onPointerCancel: () => setDrag(null),
    onKeyDown(event: KeyboardEvent) {
      const { group, index } = at;
      const to: Record<string, Place> = {
        ArrowUp: { group, index: index - 1 },
        ArrowDown: { group, index: index + 1 },
        ArrowLeft: { group: group - 1, index },
        ArrowRight: { group: group + 1, index },
      };
      const place = to[event.key];
      if (!place) return;
      event.preventDefault();
      const target = groups[place.group];
      if (!target) return;
      const last = target.length - (place.group === group ? 1 : 0);
      if (place.index < 0 || (place.group === group && place.index > last))
        return;
      focus.current = id;
      move(id, { ...place, index: Math.min(place.index, last) });
    },
  });

  const total = groups.flat().length;
  // Later rounds get their groups from the results.
  const resizable = !round || round === 1;
  // Once drawn, every group must stay big enough to play.
  const least = drawn ? Math.max(2, size ? 2 : qualifiers) : 0;
  const canGrow =
    groups.length < MOST_GROUPS && total >= least * (groups.length + 1);
  const canShrink =
    groups.length > (size ? 2 : 1) &&
    (!size || total <= size * (groups.length - 1));

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div>
          <h2 className="text-xl">{title}</h2>
          <p className="mt-1 max-w-prose text-sm text-muted-foreground">
            {plural(total, "entry", "entries")}. Drag a player by the dots to
            another place or group. The best {qualifiers} of each group go to{" "}
            {size ? "the next round" : "the knockout"}.
            {size &&
              " If a group is full, the player swaps with the one you drop them on."}
            {drawn &&
              ` You can change this until the first ${size ? "result of the round" : "score"} is entered.`}
            {drawn && !size && " Groups of another size get a new schedule."}
            {resizable &&
              (drawn || groups.length > 1) &&
              " When you add players or groups, the others stay where they are."}
          </p>
        </div>
        {resizable && (
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="icon"
              aria-label="Fewer groups"
              disabled={!canShrink || pending}
              onClick={() => remove(groups.length - 1)}
            >
              <Minus />
            </Button>
            <output className="min-w-20 text-center font-semibold">
              {plural(groups.length, "group")}
            </output>
            <Button
              variant="secondary"
              size="icon"
              aria-label="More groups"
              disabled={!canGrow}
              onClick={() => save(addGroup(groups, least))}
            >
              <Plus />
            </Button>
          </div>
        )}
      </div>
      <div
        ref={board}
        className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3"
      >
        {groups.map((members, group) => {
          const others = members.filter((id) => id !== drag?.id);
          const line = drag?.over.group === group ? drag.over.index : -1;
          const swaps = line >= 0 && isFull(drag!.id, group);
          return (
            <section
              key={group}
              data-group={group}
              aria-label={`Group ${groupName(group)}`}
              className={cn(
                "rounded-lg border border-border bg-card",
                line >= 0 && "border-primary",
              )}
            >
              <h3 className="flex min-h-13 items-center border-b border-border py-1 pr-1 pl-4 text-lg">
                Group {groupName(group)}
                <span className="mr-3 ml-auto font-sans text-sm font-normal text-muted-foreground">
                  {size
                    ? `${members.length} of ${size}`
                    : plural(members.length, "entry", "entries")}
                </span>
                {resizable && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="shrink-0"
                    disabled={!canShrink || pending}
                    title={
                      canShrink
                        ? undefined
                        : "The other groups have no room for these players"
                    }
                    aria-label={`Delete group ${groupName(group)}`}
                    onClick={() => remove(group)}
                  >
                    <Trash2 />
                  </Button>
                )}
              </h3>
              <ol className="min-h-14 py-1">
                {members.map((id, index) => (
                  <li
                    key={id}
                    data-entry={id}
                    className={cn(
                      "flex items-center border-y-2 border-transparent pr-1",
                      id === drag?.id && "opacity-40",
                      swaps &&
                        id === (others[line] ?? others.at(-1)) &&
                        "border-y-primary bg-secondary",
                      !swaps &&
                        line >= 0 &&
                        id === others[line] &&
                        "border-t-primary",
                      !swaps &&
                        line >= others.length &&
                        id === others.at(-1) &&
                        "border-b-primary",
                    )}
                  >
                    <button
                      type="button"
                      id={`handle-${id}`}
                      aria-label={`Move ${names[id]}`}
                      title="Drag, or use the arrow keys"
                      className="flex size-11 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground hover:text-foreground active:cursor-grabbing"
                      {...handle(id, { group, index })}
                    >
                      <GripVertical className="size-5" aria-hidden />
                    </button>
                    <span className="line-clamp-2 min-w-0 flex-1 text-sm leading-tight font-medium">
                      {names[id]}
                    </span>
                    <Select
                      aria-label={`Group of ${names[id]}`}
                      className="w-17 shrink-0"
                      value={group}
                      onChange={(event) => {
                        const to = Number(event.target.value);
                        move(id, { group: to, index: groups[to]!.length });
                      }}
                    >
                      {groups.map((_, to) => (
                        <option key={to} value={to}>
                          {groupName(to)}
                        </option>
                      ))}
                    </Select>
                    {resizable && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="shrink-0"
                        disabled={pending}
                        aria-label={`Remove ${names[id]}`}
                        onClick={() =>
                          run(
                            (confirmed) =>
                              removeEntryAction({
                                competitionId,
                                entryId: id,
                                confirmed,
                              }),
                            {
                              ask: drawn ? askToRemove(names[id]!) : undefined,
                            },
                          )
                        }
                      >
                        <Trash2 />
                      </Button>
                    )}
                  </li>
                ))}
              </ol>
              {add?.(group)}
            </section>
          );
        })}
      </div>
      <p role="status" className="sr-only">
        {message}
      </p>
      {drag && (
        <div
          ref={(node) => {
            label.current = node;
            if (node)
              node.style.translate = `${pointer.current.x + 12}px ${pointer.current.y - 22}px`;
          }}
          aria-hidden
          className="pointer-events-none fixed top-0 left-0 z-50 rounded-md border border-primary bg-popover px-3 py-2 text-sm font-semibold"
        >
          {names[drag.id]}
        </div>
      )}
    </section>
  );
}
