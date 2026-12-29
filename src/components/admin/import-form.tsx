"use client";

import { Download, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  correctCsvAction,
  importParticipantsAction,
} from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Info } from "@/components/ui/info";
import {
  PARTICIPANT_COLUMNS,
  PARTICIPANT_STATUS_LABELS,
} from "@/lib/constants";
import { toCsv } from "@/lib/csv";
import { plural } from "@/lib/utils";
import type { CorrectedCsv } from "@/server/correct-csv";
import { useRun } from "./run";

const EXAMPLE = toCsv([
  [...PARTICIPANT_COLUMNS],
  ["Ayesha Rahman", "Web", "Engineer", "ayesha@example.com", "confirmed"],
  ["Karim Uddin", "QA", "", "", ""],
]);
const COLUMN_HELP: Record<(typeof PARTICIPANT_COLUMNS)[number], string> = {
  name: "Required.",
  department: "Optional.",
  designation: "Optional. The job title.",
  email: "Optional. Only organisers can see it.",
  status: "Optional. Registered, confirmed or withdrawn.",
};

export function ImportForm({
  eventId,
  canCorrect,
}: {
  eventId: string;
  canCorrect: boolean;
}) {
  const correct = useRun();
  const add = useRun();
  const [file, setFile] = useState<File>();
  const [review, setReview] = useState<CorrectedCsv | null>(null);
  const [outcome, setOutcome] = useState<{
    added: number;
    skipped: string[];
  } | null>(null);

  async function save(text: string, lines?: number[]) {
    const result = await add.run(() =>
      importParticipantsAction({ eventId, text, lines }),
    );
    if (!result?.ok) return;
    setOutcome(result.data);
    setReview(null);
  }

  const form = (
    <form
      // Hidden, not gone, so that the chosen file is still there afterwards.
      hidden={Boolean(review)}
      className="space-y-5"
      onSubmit={async (event) => {
        event.preventDefault();
        const { submitter } = event.nativeEvent as SubmitEvent;
        const text = await file?.text();
        if (!text) return;
        setOutcome(null);
        if (submitter?.getAttribute("value") !== "ai") return save(text);
        const result = await correct.run(() =>
          correctCsvAction({ eventId, text }),
        );
        if (result?.ok) setReview(result.data);
      }}
    >
      <Format />
      <Field label="CSV file">
        {(props) => (
          <Input
            {...props}
            type="file"
            accept=".csv,text/csv"
            required
            disabled={correct.pending || add.pending}
            onChange={(event) => {
              setFile(event.target.files?.[0]);
              setOutcome(null);
            }}
            className="h-auto py-2 file:mr-3 file:h-8 file:rounded-sm file:bg-secondary file:px-3 file:text-sm file:font-semibold"
          />
        )}
      </Field>
      {outcome && (
        <div role="status" className="text-sm">
          <p className="font-semibold">
            {plural(outcome.added, "person", "people")} added
            {outcome.skipped.length > 0 &&
              `, ${plural(outcome.skipped.length, "line")} skipped`}
            .
          </p>
          <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-muted-foreground">
            {outcome.skipped.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {canCorrect && (
          <div className="flex items-center gap-1 max-sm:w-full">
            <Button
              type="submit"
              value="ai"
              pending={correct.pending}
              disabled={add.pending}
              className="max-sm:flex-1"
            >
              {!correct.pending && <Sparkles aria-hidden />}
              {correct.pending ? "Checking the file" : "Correct with AI"}
            </Button>
            <Info label="How the AI correction works">
              <ol className="list-decimal space-y-1.5 pl-4">
                <li>
                  Your file goes to an AI model through OpenRouter, with the
                  names of the departments you already have.
                </li>
                <li>
                  The AI finds the columns, even when they are named or ordered
                  differently. It repairs names, departments, designations,
                  email addresses and registrations. It is told to leave unknown
                  details empty.
                </li>
                <li>
                  You compare each person with the line in your file, changed
                  ones first. Nothing is saved until you add the people.
                </li>
              </ol>
              <p className="mt-2">
                Up to 200 lines at a time. It can take a minute.
              </p>
            </Info>
          </div>
        )}
        <Button
          type="submit"
          variant={canCorrect ? "secondary" : "primary"}
          pending={add.pending}
          disabled={correct.pending}
          className="max-sm:w-full"
        >
          {canCorrect ? "Import as it is" : "Import"}
        </Button>
      </div>
      {!canCorrect && (
        <p className="text-sm text-muted-foreground">
          AI correction is off. To use it, set OPENROUTE_API_KEY on the server
          and restart it.
        </p>
      )}
    </form>
  );
  return (
    <>
      {form}
      {review && (
        <Review
          review={review}
          pending={add.pending}
          back={() => setReview(null)}
          save={() =>
            save(
              toCsv([
                [...PARTICIPANT_COLUMNS],
                ...review.people.map((person) =>
                  PARTICIPANT_COLUMNS.map((column) => person[column]),
                ),
              ]),
              review.people.map((person) => person.line),
            )
          }
        />
      )}
    </>
  );
}

function Format() {
  return (
    <section
      aria-labelledby="csv-format"
      className="space-y-3 rounded-md border border-border p-4 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3 id="csv-format" className="text-base font-semibold">
          CSV format
        </h3>
        <Button asChild variant="ghost" size="sm" className="-mr-3">
          <a
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(EXAMPLE)}`}
            download="participants-example.csv"
          >
            <Download aria-hidden /> Download example
          </a>
        </Button>
      </div>
      <pre
        tabIndex={0}
        aria-label="Example"
        className="overflow-x-auto rounded-sm bg-background p-3 font-mono"
      >
        {EXAMPLE}
      </pre>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
        {PARTICIPANT_COLUMNS.map((column) => (
          <div key={column} className="contents">
            <dt className="font-semibold">{column}</dt>
            <dd className="text-muted-foreground">{COLUMN_HELP[column]}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Review({
  review: { people, leftOut },
  pending,
  save,
  back,
}: {
  review: CorrectedCsv;
  pending: boolean;
  save: () => void;
  back: () => void;
}) {
  const summary = useRef<HTMLParagraphElement>(null);
  // The button that was pressed is gone. Continue here, also for keyboards.
  useEffect(() => summary.current?.focus(), []);
  const changed = people.filter((person) => person.changed);
  // What needs a look comes first.
  const sorted = [...changed, ...people.filter((person) => !person.changed)];
  return (
    <div className="space-y-5">
      <p ref={summary} tabIndex={-1} className="outline-none">
        <span className="font-semibold">
          {plural(people.length, "person", "people")} found, {changed.length}{" "}
          changed.
        </span>{" "}
        Nothing is saved yet. Compare each person with the line in your file.
      </p>
      {people.length > 0 && (
        <ul
          tabIndex={0}
          aria-label="People found"
          className="max-h-[45dvh] divide-y divide-border overflow-y-auto rounded-md border border-border"
        >
          {sorted.map((person, index) => (
            <li key={index} className="space-y-1 px-4 py-3 text-sm">
              <p className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span className="text-base font-semibold break-words">
                  {person.name}
                </span>
                <span className="text-muted-foreground">
                  {PARTICIPANT_STATUS_LABELS[person.status]}
                </span>
              </p>
              <p className="break-words">
                {[
                  person.department && `Department: ${person.department}`,
                  person.designation && `Designation: ${person.designation}`,
                  person.email,
                ]
                  .filter(Boolean)
                  .join(", ") || "No other details"}
              </p>
              <p className="break-words text-muted-foreground">
                {person.changed && (
                  <span className="font-semibold text-foreground">
                    Changed.{" "}
                  </span>
                )}
                Line {person.line} in your file: {person.original}
              </p>
            </li>
          ))}
        </ul>
      )}
      {leftOut.length > 0 && (
        <div className="text-sm">
          <p className="font-semibold">
            {plural(leftOut.length, "line")} left out. Check that nobody is
            missing.
          </p>
          <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto break-words text-muted-foreground">
            {leftOut.map(({ line, text }) => (
              <li key={line}>
                Line {line}: {text}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" disabled={pending} onClick={back}>
          Back
        </Button>
        <Button pending={pending} disabled={!people.length} onClick={save}>
          Add {plural(people.length, "person", "people")}
        </Button>
      </div>
    </div>
  );
}
