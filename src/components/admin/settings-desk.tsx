"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import {
  changePasswordAction,
  createUserAction,
  updateDisplayAction,
  updateLeaderboardAction,
  updateUserAction,
} from "@/app/admin/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import {
  DISPLAY_SECTIONS,
  DISPLAY_SECTION_LABELS,
  ROLES,
  ROLE_HELP,
  ROLE_LABELS,
} from "@/lib/constants";
import { accountFields, emailSchema, passwordSchema } from "@/lib/schemas";
import type { EventRow } from "@/server/events";
import type { UserRow } from "@/server/users";
import { OrderList } from "./order-list";
import { useRun } from "./run";

const card = "max-w-2xl rounded-lg border border-border bg-card p-4 sm:p-6";

export function LeaderboardForm({
  eventId,
  leaderboard,
}: {
  eventId: string;
  leaderboard: EventRow["leaderboard"];
}) {
  const { run, pending } = useRun();
  return (
    <form
      className={`${card} space-y-5`}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const points = (name: string) => Number(data.get(name));
        void run(
          () =>
            updateLeaderboardAction({
              eventId,
              enabled: data.get("enabled") === "on",
              mode: data.get("mode") as "people" | "departments",
              points: {
                first: points("first"),
                second: points("second"),
                third: points("third"),
                participation: points("participation"),
              },
            }),
          { success: "Championship settings saved" },
        );
      }}
    >
      <Checkbox
        name="enabled"
        defaultChecked={leaderboard.enabled}
        label="Show the championship table"
        hint="It adds up points over all sports, from confirmed results only."
      />
      <Field label="Points go to">
        {(props) => (
          <Select {...props} name="mode" defaultValue={leaderboard.mode}>
            <option value="people">People</option>
            <option value="departments">Departments</option>
          </Select>
        )}
      </Field>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {(
          [
            ["first", "Champion"],
            ["second", "Runner-up"],
            ["third", "Third place"],
            ["participation", "Taking part"],
          ] as const
        ).map(([name, label]) => (
          <Field key={name} label={label}>
            {(props) => (
              <Input
                {...props}
                name={name}
                type="number"
                min={0}
                max={1000}
                step="any"
                required
                defaultValue={leaderboard.points[name]}
              />
            )}
          </Field>
        ))}
      </div>
      <Button type="submit" pending={pending}>
        Save championship settings
      </Button>
    </form>
  );
}

export function DisplayForm({
  eventId,
  display,
}: {
  eventId: string;
  display: EventRow["display"];
}) {
  const { run, pending } = useRun();
  const [sections, setSections] = useState<string[]>(display.sections);
  return (
    <form
      className={`${card} space-y-5`}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        void run(
          () =>
            updateDisplayAction({
              eventId,
              sections: sections as EventRow["display"]["sections"],
              seconds: Number(data.get("seconds")),
              message: String(data.get("message")),
            }),
          { success: "TV display saved" },
        );
      }}
    >
      <p className="text-sm text-muted-foreground">
        Every screen shows one sport. To keep a TV on one sport, open the TV
        display and click that sport at the bottom.
      </p>
      <div>
        <p className="mb-2 text-sm font-semibold">What is shown, in order</p>
        <OrderList
          value={sections}
          onChange={setSections}
          options={DISPLAY_SECTIONS.map((value) => ({
            value,
            label: DISPLAY_SECTION_LABELS[value],
          }))}
        />
      </div>
      <Field label="Seconds per screen" className="max-w-48">
        {(props) => (
          <Input
            {...props}
            name="seconds"
            type="number"
            min={5}
            max={120}
            required
            defaultValue={display.seconds}
          />
        )}
      </Field>
      <Field
        label="Message at the bottom (optional)"
        hint="For example: lunch at 13:00 in the lounge."
      >
        {(props) => (
          <Input
            {...props}
            name="message"
            maxLength={160}
            defaultValue={display.message}
          />
        )}
      </Field>
      <Button type="submit" pending={pending}>
        Save TV display
      </Button>
    </form>
  );
}

const passwordForm = z
  .object({
    current: z.string().min(1, "Enter your current password."),
    next: passwordSchema,
    again: z.string(),
  })
  .refine((value) => value.next === value.again, {
    path: ["again"],
    error: "The two passwords differ.",
  });

export function PasswordForm() {
  const { run, pending } = useRun();
  const router = useRouter();
  const form = useForm({
    resolver: zodResolver(passwordForm),
    defaultValues: { current: "", next: "", again: "" },
  });
  const { errors } = form.formState;
  const field = (
    name: "current" | "next" | "again",
    label: string,
    hint?: string,
  ) => (
    <Field label={label} hint={hint} error={errors[name]?.message}>
      {(props) => (
        <Input
          {...props}
          {...form.register(name)}
          type="password"
          autoComplete={
            name === "current" ? "current-password" : "new-password"
          }
        />
      )}
    </Field>
  );
  return (
    <form
      noValidate
      className={`${card} space-y-5`}
      onSubmit={form.handleSubmit(async ({ current, next }) => {
        const result = await run(
          () => changePasswordAction({ current, next }),
          {
            success: "Password changed. Sign in with the new one.",
          },
        );
        if (result?.ok) router.push("/admin/login");
      })}
    >
      {field("current", "Current password")}
      {field("next", "New password", "At least 12 characters.")}
      {field("again", "New password again")}
      <p className="text-sm text-muted-foreground">
        You are signed out on every device afterwards.
      </p>
      <Button type="submit" pending={pending}>
        Change password
      </Button>
    </form>
  );
}

interface Choices {
  events: { id: string; title: string }[];
  /** Competitions of the event being worked on. */
  competitions: { id: string; name: string }[];
}

export function AccountDesk({
  accounts,
  ownId,
  ...choices
}: Choices & { accounts: UserRow[]; ownId: string }) {
  const [open, setOpen] = useState<{ account?: UserRow } | null>(null);
  return (
    <>
      <Button className="mb-5" onClick={() => setOpen({})}>
        <UserPlus aria-hidden /> Add account
      </Button>
      <ul className="max-w-4xl overflow-hidden rounded-lg border border-border bg-card">
        {accounts.map((account) => (
          <li
            key={account.id}
            className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-4 py-2.5 first:border-t-0"
          >
            <div className="min-w-0 flex-1 basis-56">
              <p className="truncate font-semibold">
                {account.name}
                {account.id === ownId && " (you)"}
              </p>
              <p className="truncate text-sm text-muted-foreground">
                {account.email}
              </p>
            </div>
            <Badge>{ROLE_LABELS[account.role]}</Badge>
            {account.disabled && <Badge tone="bad">Disabled</Badge>}
            <Button
              variant="ghost"
              aria-label={`Edit ${account.name}`}
              onClick={() => setOpen({ account })}
            >
              Edit
            </Button>
          </li>
        ))}
      </ul>
      <Dialog
        open={open !== null}
        onOpenChange={() => setOpen(null)}
        title={open?.account ? `Edit ${open.account.name}` : "Add account"}
      >
        <AccountForm
          key={open?.account?.id}
          account={open?.account}
          close={() => setOpen(null)}
          {...choices}
        />
      </Dialog>
    </>
  );
}

const accountForm = (isNew: boolean) =>
  z.object({
    ...accountFields,
    email: emailSchema,
    disabled: z.boolean(),
    password: isNew
      ? passwordSchema
      : z.union([z.literal(""), passwordSchema], "Use at least 12 characters."),
  });

function AccountForm({
  account,
  events,
  competitions,
  close,
}: Choices & { account?: UserRow; close: () => void }) {
  const { run, pending } = useRun();
  const form = useForm({
    resolver: zodResolver(accountForm(!account)),
    defaultValues: {
      name: account?.name ?? "",
      email: account?.email ?? "",
      role: account?.role ?? "scorekeeper",
      eventIds: account?.eventIds ?? [],
      competitionIds: account?.competitionIds ?? [],
      disabled: account?.disabled ?? false,
      password: "",
    },
  });
  const role = useWatch({ control: form.control, name: "role" });
  // Competitions of other events have no checkbox here, so keep them as is.
  const elsewhere = (account?.competitionIds ?? []).filter(
    (id) => !competitions.some((item) => item.id === id),
  );
  const { errors } = form.formState;
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit(async ({ email, disabled, ...rest }) => {
        const values = {
          ...rest,
          competitionIds: [...new Set([...rest.competitionIds, ...elsewhere])],
        };
        const result = await run<unknown>(
          () =>
            account
              ? updateUserAction({ ...values, disabled, userId: account.id })
              : createUserAction({ ...values, email }),
          { success: account ? "Account saved" : "Account created" },
        );
        if (result?.ok) close();
      })}
    >
      <Field label="Name" error={errors.name?.message}>
        {(props) => (
          <Input {...props} {...form.register("name")} autoComplete="off" />
        )}
      </Field>
      <Field label="Email" error={errors.email?.message}>
        {(props) => (
          <Input
            {...props}
            {...form.register("email")}
            type="email"
            autoComplete="off"
            readOnly={Boolean(account)}
          />
        )}
      </Field>
      <Field
        label={account ? "New password (optional)" : "Password"}
        hint={
          account
            ? "Leave it empty to keep the current one. A new one signs this person out."
            : "At least 12 characters. Give it to the person in a safe way."
        }
        error={errors.password?.message}
      >
        {(props) => (
          <Input
            {...props}
            {...form.register("password")}
            type="password"
            autoComplete="new-password"
          />
        )}
      </Field>
      <Field label="Role" hint={ROLE_HELP[role]}>
        {(props) => (
          <Select {...props} {...form.register("role")}>
            {ROLES.map((value) => (
              <option key={value} value={value}>
                {ROLE_LABELS[value]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {role !== "super_admin" && (
        <fieldset>
          <legend className="text-sm font-semibold">Events</legend>
          {events.map((event) => (
            <Checkbox
              key={event.id}
              label={event.title}
              value={event.id}
              {...form.register("eventIds")}
            />
          ))}
        </fieldset>
      )}
      {role === "scorekeeper" && competitions.length > 0 && (
        <fieldset>
          <legend className="text-sm font-semibold">
            Only these competitions
          </legend>
          <p className="text-sm text-muted-foreground">
            Choose none to allow every competition of the events above.
          </p>
          {competitions.map((item) => (
            <Checkbox
              key={item.id}
              label={item.name}
              value={item.id}
              {...form.register("competitionIds")}
            />
          ))}
        </fieldset>
      )}
      {account && (
        <Checkbox
          label="Disabled"
          hint="This person can no longer sign in."
          {...form.register("disabled")}
        />
      )}
      <Button type="submit" className="w-full" pending={pending}>
        {account ? "Save account" : "Create account"}
      </Button>
    </form>
  );
}
