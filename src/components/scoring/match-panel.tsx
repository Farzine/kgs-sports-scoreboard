"use client";

import { ExternalLink } from "lucide-react";
import Link from "next/link";
import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ComponentType,
} from "react";
import {
  awardWalkoverAction,
  correctMatchAction,
  finalizeMatchAction,
  removeExtraMatchAction,
  reopenMatchAction,
  resetMatchAction,
  restoreMatchAction,
  saveScoreAction,
  startMatchAction,
} from "@/app/admin/actions";
import { useRun } from "@/components/admin/run";
import { Emblem } from "@/components/brand/emblem";
import { Badge, LiveBadge, STATUS_LABELS } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { formatClock } from "@/lib/time";
import type { AuditRow } from "@/server/audit";
import type { MatchView } from "@/server/views";
import { duelEngine, fieldEngine } from "@/sports";
import { ChessForm } from "./chess-form";
import { DartsForm } from "./darts-form";
import { Draft } from "./draft";
import { EntryFields, EntryRow } from "./field-entry";
import { FifaForm } from "./fifa-form";
import { NfsForm } from "./nfs-form";
import { SaveState, type DuelFormProps } from "./parts";
import { TableTennisForm } from "./table-tennis-form";
import { inText } from "@/lib/utils";

/* eslint-disable @typescript-eslint/no-explicit-any -- the sport decides the score type */
const FORMS: Record<
  MatchView["sport"],
  ComponentType<DuelFormProps<any, any>>
> = {
  fifa: FifaForm,
  chess: ChessForm,
  nfs: NfsForm,
  darts: DartsForm,
  "table-tennis": TableTennisForm,
};
/* eslint-enable @typescript-eslint/no-explicit-any */

interface Props {
  match: MatchView;
  rules: unknown;
  timezone: string;
  history: AuditRow[];
  can: { score: boolean; manage: boolean };
}

/** Everything a scorekeeper does with one match. */
export function MatchPanel(props: Props) {
  const { match, history, timezone, can } = props;
  const [correcting, setCorrecting] = useState(false);
  const known = match.sides.every((side) => side.known);
  const final = match.status === "completed";

  return (
    <section
      aria-label="Match"
      data-sport={match.sport}
      className="rounded-lg border border-border bg-card"
    >
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border p-4 sm:px-6">
        <Emblem sport={match.sport} className="size-10" />
        {/* On a phone the names get a row of their own. */}
        <div className="min-w-0 flex-1 max-sm:order-1 max-sm:basis-full">
          <h2 className="text-lg leading-tight">
            {match.sides.length
              ? match.sides.map((side) => side.name).join(" v ")
              : match.label}
          </h2>
          <p className="text-sm text-muted-foreground">
            {match.competition}
            {match.sides.length > 0 && `, ${inText(match.label)}`}
            {match.venue && `, ${match.venue}`}
            {match.scheduledAt &&
              `, ${formatClock(match.scheduledAt, timezone)}`}
          </p>
        </div>
        {match.status === "live" ? (
          <LiveBadge />
        ) : (
          <Badge tone={final ? "good" : "neutral"}>
            {STATUS_LABELS[match.status]}
          </Badge>
        )}
        <Link
          href={`/matches/${match.id}`}
          className="grid size-11 place-items-center text-muted-foreground hover:text-foreground max-sm:-my-2 max-sm:-mr-2 max-sm:ml-auto"
          aria-label="Open the public page of this match"
          title="Public page"
        >
          <ExternalLink className="size-5" />
        </Link>
      </header>

      {/* The fields follow the width of the panel, not of the screen. */}
      <div className="@container p-4 sm:p-6">
        {match.result?.type === "bye" ? (
          <p>This is a bye. The player goes straight to the next round.</p>
        ) : !known ? (
          <p className="text-muted-foreground">
            The players are not known yet. They appear here by themselves when
            the matches before this one are final.
          </p>
        ) : final && correcting ? (
          <Correction {...props} close={() => setCorrecting(false)} />
        ) : final ? (
          <Final {...props} correct={() => setCorrecting(true)} />
        ) : !can.score ? (
          <Result match={match} />
        ) : match.sides.length ? (
          <Duel {...props} />
        ) : (
          <Round {...props} />
        )}
      </div>

      {can.score && !final && known && <Extras match={match} can={can} />}
      <History rows={history} timezone={timezone} manage={can.manage} />
    </section>
  );
}

const namesOf = (match: MatchView) => ({
  a: match.sides[0]!.name,
  b: match.sides[1]!.name,
});

function Duel({ match, rules }: Props) {
  const engine = duelEngine(match.sport);
  const mustDecide = match.stage === "knockout";
  const stored = match.score ?? engine.empty(rules);
  const [draft] = useState(
    () =>
      new Draft<unknown>(
        stored,
        match.version,
        (score, version) =>
          saveScoreAction({ matchId: match.id, version, score }),
        (score) => {
          const parsed = engine.scoreSchema.safeParse(score);
          return parsed.success
            ? engine.impossible(parsed.data, rules)
            : parsed.error.issues[0]!.message;
        },
      ),
  );
  const state = useSyncExternalStore(draft.subscribe, draft.get, draft.get);
  const { run, pending } = useRun();

  useEffect(() => {
    draft.receive(
      match.score ?? duelEngine(match.sport).empty(rules),
      match.version,
    );
  }, [draft, match.score, match.version, match.sport, rules]);

  useEffect(() => {
    if (state.state === "saved") return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [state.state]);

  const Form = FORMS[match.sport];
  const verdict = engine.evaluate(state.value, rules, { mustDecide });
  const summary = engine.summary(state.value, rules);
  const names = namesOf(match);

  return (
    <div className="space-y-6">
      {match.status === "scheduled" && (
        <Button
          variant="secondary"
          size="lg"
          className="w-full"
          pending={pending}
          onClick={() =>
            run(() =>
              startMatchAction({
                matchId: match.id,
                version: draft.get().version,
              }),
            )
          }
        >
          Start the match (shows it as live)
        </Button>
      )}
      <Form
        value={state.value}
        onChange={draft.change}
        rules={rules}
        names={names}
        mustDecide={mustDecide}
      />
      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-card px-4 pt-4 pb-4 max-md:bottom-[calc(4rem+env(safe-area-inset-bottom))] sm:-mx-6 sm:px-6 max-md:[@media(max-height:44rem)]:static">
        <div className="min-w-0 flex-1 basis-52">
          {(match.score !== null || state.state !== "saved") && (
            <SaveState draft={state} />
          )}
          {state.state === "stale" ? (
            <Button
              variant="secondary"
              size="sm"
              className="mt-2"
              onClick={() => draft.replace(stored, match.version)}
            >
              Show the latest score
            </Button>
          ) : (
            !verdict.ok && (
              <p className="text-sm text-muted-foreground">
                {verdict.problems.join(" ")}
              </p>
            )
          )}
        </div>
        <Button
          size="lg"
          className="max-sm:w-full"
          disabled={!verdict.ok || state.state === "stale"}
          pending={pending}
          onClick={async () => {
            if (!(await draft.flush())) return;
            const outcome = verdict.ok ? verdict.outcome : null;
            await run(
              (confirmed) =>
                finalizeMatchAction({
                  matchId: match.id,
                  version: draft.get().version,
                  score: draft.get().value,
                  confirmed,
                }),
              {
                ask: {
                  title: "Make this result final?",
                  body: `${names.a} ${summary.a}-${summary.b} ${names.b}${summary.detail ? ` (${summary.detail})` : ""}. ${
                    outcome === "a" || outcome === "b"
                      ? `${names[outcome]} wins.`
                      : outcome === "draw"
                        ? "The match ends in a draw."
                        : "Nobody gets points."
                  } Standings and later rounds are updated at once.`,
                  action: "Finalize result",
                },
                success: "Result is final",
              },
            );
          }}
        >
          Finalize
        </Button>
      </div>
    </div>
  );
}

function Round({ match, rules }: Props) {
  const { run, pending } = useRun();
  const [filter, setFilter] = useState("");
  // Stable order while typing. The ranking is shown next to each name.
  const slots = match.field.toSorted((x, y) => x.name.localeCompare(y.name));
  const engine = fieldEngine(match.sport);
  const part = match.group ? "group" : "round";
  const open = slots.filter(
    (slot) => !slot.entered || engine.incomplete(slot.data, rules),
  );
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {slots.length > 8 && (
          <Input
            type="search"
            aria-label="Find a player in this round"
            placeholder="Find a player"
            className="max-w-xs flex-1"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          />
        )}
        {match.status === "scheduled" && (
          <Button
            variant="secondary"
            pending={pending}
            onClick={() =>
              run(() =>
                startMatchAction({ matchId: match.id, version: match.version }),
              )
            }
          >
            Start the {part}
          </Button>
        )}
      </div>
      <ul className="rounded-lg border border-border">
        {slots
          .filter((slot) =>
            slot.name.toLowerCase().includes(filter.trim().toLowerCase()),
          )
          .map((slot) => (
            <EntryRow
              key={slot.entryId}
              match={match}
              slot={slot}
              rules={rules}
              disabled={false}
            />
          ))}
      </ul>
      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-card px-4 py-4 max-md:bottom-[calc(4rem+env(safe-area-inset-bottom))] sm:-mx-6 sm:px-6 max-md:[@media(max-height:44rem)]:static">
        <p className="min-w-0 flex-1 basis-52 text-sm text-muted-foreground">
          {open.length
            ? `Missing: ${open
                .slice(0, 4)
                .map((slot) => slot.name)
                .join(
                  ", ",
                )}${open.length > 4 ? ` and ${open.length - 4} more` : ""}.`
            : "Everyone has a result."}
        </p>
        <Button
          size="lg"
          className="max-sm:w-full"
          disabled={open.length > 0}
          pending={pending}
          onClick={() =>
            run(
              (confirmed) =>
                finalizeMatchAction({
                  matchId: match.id,
                  version: match.version,
                  confirmed,
                }),
              {
                ask: {
                  title: `Close ${inText(match.label)}?`,
                  body: match.group
                    ? "The ranking becomes final. When every group of the round is closed, those who got through are spread over the next one."
                    : "The ranking becomes final and the next round is filled with everyone who got through.",
                  action: `Close the ${part}`,
                },
                success: match.group ? "Group is final" : "Round is final",
              },
            )
          }
        >
          Close the {part}
        </Button>
      </div>
    </div>
  );
}

function Result({ match }: { match: MatchView }) {
  if (match.sides.length)
    return (
      <p className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 py-4 text-center text-xl font-semibold">
        <span>{match.sides[0]!.name}</span>
        <span className="score text-5xl">
          {match.summary
            ? `${match.summary.a} - ${match.summary.b}`
            : match.result?.type === "walkover"
              ? "Walkover"
              : "v"}
        </span>
        <span>{match.sides[1]!.name}</span>
        {match.summary?.detail && (
          <span className="w-full text-base font-normal text-muted-foreground">
            {match.summary.detail}
          </span>
        )}
        {match.winner && (
          <span className="w-full text-base text-primary">
            {namesOf(match)[match.winner]} won
            {match.result?.type === "walkover" && " by walkover"}
          </span>
        )}
      </p>
    );
  return (
    <ol className="rounded-lg border border-border">
      {match.field.map((slot) => (
        <li
          key={slot.entryId}
          className="flex items-center gap-3 border-t border-border px-4 py-2.5 first:border-t-0"
        >
          <span className="w-6 text-right score text-muted-foreground">
            {slot.rank}
          </span>
          <span className="flex-1">{slot.name}</span>
          <span className="score text-lg">
            {slot.entered ? slot.primary : "–"}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Final({ match, can, correct }: Props & { correct: () => void }) {
  const { run, pending } = useRun();
  const target = { matchId: match.id, version: match.version };
  return (
    <div className="space-y-6">
      <Result match={match} />
      {can.manage ? (
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={correct}>
            Correct the result
          </Button>
          <Button
            variant="secondary"
            pending={pending}
            onClick={() =>
              run((confirmed) => reopenMatchAction({ ...target, confirmed }), {
                ask: {
                  title: "Open this match again?",
                  body: "The score stays, but the result no longer counts until it is final again.",
                  action: "Reopen match",
                },
                success: "Match is open again",
              })
            }
          >
            Reopen
          </Button>
          <ResetButton match={match} />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          This result is final. Ask an event admin if it needs a correction.
        </p>
      )}
    </div>
  );
}

/** Edits a final result and saves it in one step. */
function Correction({ match, rules, close }: Props & { close: () => void }) {
  const [score, setScore] = useState(match.score);
  const [field, setField] = useState(() =>
    match.field
      .map(({ entryId, name, data }) => ({ entryId, name, data }))
      .toSorted((x, y) => x.name.localeCompare(y.name)),
  );
  const { run, pending } = useRun();
  const duel = match.sides.length > 0;
  const mustDecide = match.stage === "knockout";
  const value = duel
    ? (score ?? duelEngine(match.sport).empty(rules))
    : undefined;
  const verdict = duel
    ? duelEngine(match.sport).evaluate(value, rules, { mustDecide })
    : null;
  const Form = FORMS[match.sport];
  return (
    <div className="space-y-6">
      <p className="rounded-md border border-gold/50 px-4 py-3 text-gold">
        You are correcting a final result. Nothing changes until you save.
      </p>
      {duel ? (
        <Form
          value={value}
          onChange={setScore}
          rules={rules}
          names={namesOf(match)}
          mustDecide={mustDecide}
        />
      ) : (
        <ul className="rounded-lg border border-border">
          {field.map((slot) => (
            <li
              key={slot.entryId}
              className="border-t border-border p-4 first:border-t-0"
            >
              <p className="mb-3 text-lg font-semibold">{slot.name}</p>
              <EntryFields
                sport={match.sport}
                name={slot.name}
                data={slot.data}
                rules={rules}
                onChange={(data) =>
                  setField(
                    field.map((item) =>
                      item === slot ? { ...item, data } : item,
                    ),
                  )
                }
              />
            </li>
          ))}
        </ul>
      )}
      {verdict && !verdict.ok && (
        <p className="text-sm text-muted-foreground">
          {verdict.problems.join(" ")}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="secondary" onClick={close}>
          Cancel
        </Button>
        <Button
          disabled={verdict !== null && !verdict.ok}
          pending={pending}
          onClick={async () => {
            const result = await run(
              (confirmed) =>
                correctMatchAction({
                  matchId: match.id,
                  version: match.version,
                  confirmed,
                  ...(duel
                    ? { score: value }
                    : {
                        field: field.map(({ entryId, data }) => ({
                          entryId,
                          data,
                        })),
                      }),
                }),
              { success: "Correction saved" },
            );
            if (result?.ok) close();
          }}
        >
          Save correction
        </Button>
      </div>
    </div>
  );
}

function ResetButton({ match }: { match: MatchView }) {
  const { run, pending } = useRun();
  return (
    <Button
      variant="danger"
      pending={pending}
      onClick={() =>
        run(
          (confirmed) =>
            resetMatchAction({
              matchId: match.id,
              version: match.version,
              confirmed,
            }),
          {
            ask: {
              title: "Reset this match?",
              body: "The score is cleared and the match goes back to scheduled. The old score stays in the history below, where it can be restored.",
              action: "Reset match",
              danger: true,
            },
            success: "Match was reset",
          },
        )
      }
    >
      Reset
    </Button>
  );
}

function Extras({ match, can }: { match: MatchView; can: Props["can"] }) {
  const { run, pending } = useRun();
  const target = { matchId: match.id, version: match.version };
  const duel = match.sides.length > 0;
  if (!duel && !can.manage) return null;
  return (
    <details className="border-t border-border">
      <summary className="px-4 py-4 text-sm font-semibold sm:px-6">
        More options
      </summary>
      <div className="flex flex-wrap gap-3 px-4 pb-5 sm:px-6">
        {duel &&
          (["a", "b"] as const).map((side) => (
            <Button
              key={side}
              variant="secondary"
              className="h-auto min-h-11 max-w-full whitespace-normal"
              pending={pending}
              onClick={() =>
                run(
                  (confirmed) =>
                    awardWalkoverAction({ ...target, winner: side, confirmed }),
                  {
                    ask: {
                      title: `Walkover for ${namesOf(match)[side]}?`,
                      body: `Use this when ${namesOf(match)[side === "a" ? "b" : "a"]} does not show up. The result is final and no score is recorded.`,
                      action: "Give walkover",
                    },
                    success: "Walkover recorded",
                  },
                )
              }
            >
              Walkover for {namesOf(match)[side]}
            </Button>
          ))}
        {can.manage && match.status === "live" && <ResetButton match={match} />}
        {can.manage && match.stage === "extra" && (
          <Button
            variant="danger"
            pending={pending}
            onClick={() =>
              run(() => removeExtraMatchAction(target), {
                ask: {
                  title: "Delete this extra match?",
                  action: "Delete match",
                  danger: true,
                },
                success: "Match deleted",
              })
            }
          >
            Delete extra match
          </Button>
        )}
      </div>
    </details>
  );
}

const ACTIONS: Record<string, string> = {
  "match.score": "Score",
  "match.started": "Started",
  "match.finalized": "Final",
  "match.corrected": "Corrected",
  "match.reopened": "Reopened",
  "match.reset": "Reset",
  "match.restored": "Restored",
  "match.cleared": "Cleared",
  "match.scheduled": "Rescheduled",
  "match.players": "Players changed",
};

function History({
  rows,
  timezone,
  manage,
}: {
  rows: AuditRow[];
  timezone: string;
  manage: boolean;
}) {
  const { run, pending } = useRun();
  if (!rows.length) return null;
  return (
    <details className="border-t border-border">
      <summary className="px-4 py-4 text-sm font-semibold sm:px-6">
        History of this match
      </summary>
      <ol className="max-h-96 overflow-y-auto px-4 pb-4 sm:px-6">
        {rows.map((row) => {
          // Only whole-match changes keep a state that can be put back.
          const before = row.before as { key?: string } | null;
          return (
            <li
              key={row.id}
              className="flex items-center gap-4 border-t border-border py-2.5 text-sm"
            >
              <time className="shrink-0 score font-medium text-muted-foreground">
                {formatClock(row.at, timezone)}
              </time>
              <span className="min-w-0 flex-1">
                <span className="font-semibold">
                  {ACTIONS[row.action] ?? row.action}
                </span>{" "}
                {row.summary}
                <span className="block text-muted-foreground">
                  {row.userName}
                </span>
              </span>
              {manage && before?.key && (
                <Button
                  variant="ghost"
                  size="sm"
                  pending={pending}
                  onClick={() =>
                    run(
                      (confirmed) =>
                        restoreMatchAction({ auditId: row.id, confirmed }),
                      {
                        ask: {
                          title: "Restore the state before this change?",
                          body: row.summary,
                          action: "Restore",
                        },
                        success: "Earlier state restored",
                      },
                    )
                  }
                >
                  Undo
                </Button>
              )}
            </li>
          );
        })}
      </ol>
    </details>
  );
}
