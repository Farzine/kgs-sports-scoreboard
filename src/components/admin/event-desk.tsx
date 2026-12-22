"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarPlus } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  chooseEventAction,
  createEventAction,
  deleteEventAction,
  featureEventAction,
  updateEventAction,
} from "@/app/admin/actions";
import { Empty } from "@/components/site/section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  Checkbox,
  Field,
  Input,
  Select,
  Textarea,
} from "@/components/ui/field";
import {
  EVENT_STATUSES,
  EVENT_STATUS_LABELS,
  PUBLIC_STATUSES,
} from "@/lib/constants";
import { eventFields } from "@/lib/schemas";
import { formatDay } from "@/lib/time";
import type { EventRow } from "@/server/events";
import { sports, SPORTS } from "@/sports";
import { useRun } from "./run";

const schema = z.object(eventFields);
export type EventItem = Omit<EventRow, "leaderboard" | "display" | "revision">;

export function EventDesk({
  events,
  currentId,
  canCreate,
  canEdit,
}: {
  events: EventItem[];
  currentId?: string;
  canCreate: boolean;
  /** Ids of the events this person may change. */
  canEdit: string[];
}) {
  const { run, pending } = useRun();
  const [open, setOpen] = useState<{ event?: EventItem } | null>(null);
  return (
    <>
      {canCreate && (
        <Button className="mb-5" onClick={() => setOpen({})}>
          <CalendarPlus aria-hidden /> Create event
        </Button>
      )}
      {!events.length && (
        <Empty>
          {canCreate
            ? "Create the first event to get started."
            : "No event is assigned to your account yet. Ask a super admin."}
        </Empty>
      )}
      <ul className="space-y-3">
        {events.map((event) => (
          <li
            key={event.id}
            className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-lg border border-border bg-card p-4 sm:px-6"
          >
            <div className="min-w-0 flex-1 basis-64">
              <h2 className="text-lg">{event.title}</h2>
              <p className="text-sm text-muted-foreground">
                {formatDay(event.date)}
                {event.venue && `, ${event.venue}`}. Sports:{" "}
                {event.sports.map((sport) => sports[sport].name).join(", ")}.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge tone={event.status === "live" ? "good" : "neutral"}>
                {EVENT_STATUS_LABELS[event.status]}
              </Badge>
              {event.featured && <Badge tone="good">On the public site</Badge>}
            </div>
            <div className="flex flex-wrap gap-2">
              {event.id !== currentId && (
                <Button
                  variant="secondary"
                  disabled={pending}
                  onClick={() =>
                    run(() => chooseEventAction(event.id), {
                      success: `Now working on ${event.title}`,
                    })
                  }
                >
                  Work on this
                </Button>
              )}
              {canCreate && !event.featured && (
                <Button
                  variant="secondary"
                  disabled={pending || !PUBLIC_STATUSES.includes(event.status)}
                  title={
                    PUBLIC_STATUSES.includes(event.status)
                      ? undefined
                      : "Only upcoming, live and completed events can be shown"
                  }
                  onClick={() =>
                    run(() => featureEventAction({ eventId: event.id }), {
                      ask: {
                        title: `Show ${event.title} on the public site?`,
                        body: "It replaces the event that is shown now.",
                        action: "Show this event",
                      },
                      success: "The public site shows this event",
                    })
                  }
                >
                  Show on public site
                </Button>
              )}
              {canEdit.includes(event.id) && (
                <Button
                  variant="secondary"
                  aria-label={`Edit ${event.title}`}
                  onClick={() => setOpen({ event })}
                >
                  Edit
                </Button>
              )}
              {canCreate && (
                <Button
                  variant="danger"
                  disabled={pending}
                  aria-label={`Delete ${event.title}`}
                  onClick={() =>
                    run(() => deleteEventAction({ eventId: event.id }), {
                      ask: {
                        title: `Delete ${event.title}?`,
                        body: "Its participants and teams are deleted too. This works only for an event without competitions. Archive the others.",
                        action: "Delete event",
                        danger: true,
                      },
                      success: "Event deleted",
                    })
                  }
                >
                  Delete
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <Dialog
        wide
        open={open !== null}
        onOpenChange={() => setOpen(null)}
        title={open?.event ? "Edit event" : "Create event"}
      >
        <EventForm
          key={open?.event?.id}
          event={open?.event}
          close={() => setOpen(null)}
        />
      </Dialog>
    </>
  );
}

function EventForm({ event, close }: { event?: EventItem; close: () => void }) {
  const { run, pending } = useRun();
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      title: event?.title ?? "",
      description: event?.description ?? "",
      date: event?.date ?? "",
      timezone: event?.timezone ?? "Asia/Dhaka",
      venue: event?.venue ?? "",
      status: event?.status ?? "draft",
      sports: event?.sports ?? [...SPORTS],
    },
  });
  const { errors } = form.formState;
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit(async (values) => {
        const result = await run<unknown>(
          () =>
            event
              ? updateEventAction({ ...values, eventId: event.id })
              : createEventAction(values),
          { success: event ? "Changes saved" : "Event created" },
        );
        if (result?.ok) close();
      })}
    >
      <Field label="Title" error={errors.title?.message}>
        {(props) => <Input {...props} {...form.register("title")} />}
      </Field>
      <Field label="Description" error={errors.description?.message}>
        {(props) => (
          <Textarea {...props} {...form.register("description")} rows={3} />
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date" error={errors.date?.message}>
          {(props) => (
            <Input {...props} {...form.register("date")} type="date" />
          )}
        </Field>
        <Field label="Timezone" error={errors.timezone?.message}>
          {(props) => (
            <Select {...props} {...form.register("timezone")}>
              {Intl.supportedValuesOf("timeZone").map((zone) => (
                <option key={zone}>{zone}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Place" error={errors.venue?.message}>
          {(props) => <Input {...props} {...form.register("venue")} />}
        </Field>
        <Field
          label="Status"
          hint="Draft and archived events are never public."
        >
          {(props) => (
            <Select {...props} {...form.register("status")}>
              {EVENT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {EVENT_STATUS_LABELS[status]}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <fieldset>
        <legend className="text-sm font-semibold">Sports</legend>
        <div className="grid sm:grid-cols-2">
          {SPORTS.map((sport) => (
            <Checkbox
              key={sport}
              label={sports[sport].name}
              value={sport}
              {...form.register("sports")}
            />
          ))}
        </div>
        {errors.sports && (
          <p role="alert" className="text-sm text-destructive">
            {errors.sports.message}
          </p>
        )}
      </fieldset>
      <div className="flex justify-end gap-3 pt-2">
        <Button variant="secondary" onClick={close}>
          Cancel
        </Button>
        <Button type="submit" pending={pending}>
          {event ? "Save changes" : "Create event"}
        </Button>
      </div>
    </form>
  );
}
