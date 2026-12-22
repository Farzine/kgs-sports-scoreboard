import "server-only";
import { z } from "zod";
import { ROLE_LABELS, type Role } from "@/lib/constants";
import { accountFields, emailSchema, passwordSchema } from "@/lib/schemas";
import { recordAudit } from "./audit";
import {
  hashPassword,
  limitAttempts,
  verifyPassword,
  type CurrentUser,
} from "./auth";
import { connect, inTransaction } from "./db";
import { AppError } from "./errors";
import { Sessions, Users } from "./models";
import { authorize } from "./permissions";
import { idSchema, toId } from "./records";

export const createUserSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  ...accountFields,
});
export const updateUserSchema = z.object({
  userId: idSchema,
  disabled: z.boolean(),
  /** Empty keeps the current password. */
  password: z.union([z.literal(""), passwordSchema]),
  ...accountFields,
});
export const changePasswordSchema = z.object({
  current: z.string().max(200),
  next: passwordSchema,
});

export interface UserRow {
  id: string;
  email: string;
  name: string;
  role: Role;
  eventIds: string[];
  competitionIds: string[];
  disabled: boolean;
}

export async function listUsers(user: CurrentUser): Promise<UserRow[]> {
  authorize(user, "system");
  await connect();
  const users = await Users.find().sort({ name: 1 }).lean();
  return users.map((row) => ({
    id: String(row._id),
    email: row.email,
    name: row.name,
    role: row.role,
    eventIds: row.eventIds.map(String),
    competitionIds: row.competitionIds.map(String),
    disabled: row.disabled,
  }));
}

export async function createUser(
  user: CurrentUser | null,
  input: z.infer<typeof createUserSchema>,
) {
  // Only the setup script on the server passes null.
  if (user) authorize(user, "system");
  await connect();
  const { password, ...rest } = input;
  const passwordHash = await hashPassword(password);
  return inTransaction(async (session) => {
    const email = rest.email.toLowerCase();
    if (await Users.exists({ email }).session(session ?? null))
      throw new AppError(
        "invalid",
        "This email address already has an account.",
      );
    await Users.create(
      [
        {
          ...rest,
          email,
          passwordHash,
          eventIds: rest.eventIds.map(toId),
          competitionIds: rest.competitionIds.map(toId),
        },
      ],
      { session },
    );
    await recordAudit(
      user,
      {
        action: "user.created",
        summary: `${rest.name} (${ROLE_LABELS[rest.role]})`,
      },
      session,
    );
    return {};
  });
}

export async function updateUser(
  user: CurrentUser,
  { userId, password, ...input }: z.infer<typeof updateUserSchema>,
) {
  authorize(user, "system");
  await connect();
  if (userId === user.id && (input.disabled || input.role !== "super_admin"))
    throw new AppError(
      "invalid",
      "You cannot take away your own access. Ask another super admin.",
    );
  const passwordHash = password ? await hashPassword(password) : null;
  return inTransaction(async (session) => {
    const _id = toId(userId);
    const before = await Users.findOneAndUpdate(
      { _id },
      {
        $set: {
          ...input,
          eventIds: input.eventIds.map(toId),
          competitionIds: input.competitionIds.map(toId),
          ...(passwordHash && { passwordHash }),
        },
      },
      { session, returnDocument: "before" },
    ).lean();
    if (!before) throw new AppError("missing", "This account was deleted.");
    if (passwordHash || input.disabled)
      await Sessions.deleteMany({ userId: _id }, { session });
    await recordAudit(
      user,
      {
        action: "user.updated",
        summary: `${input.name} (${ROLE_LABELS[input.role]}${input.disabled ? ", disabled" : ""})${passwordHash ? ", new password" : ""}`,
        before: { role: before.role, disabled: before.disabled },
        after: { role: input.role, disabled: input.disabled },
      },
      session,
    );
    return {};
  });
}

/** Changes the person's own password and signs out every device. */
export async function changePassword(
  user: CurrentUser,
  input: z.infer<typeof changePasswordSchema>,
) {
  await connect();
  await limitAttempts(`password:${user.id}`, 10);
  const account = await Users.findById(toId(user.id))
    .select("+passwordHash")
    .lean();
  if (!account || !(await verifyPassword(input.current, account.passwordHash)))
    throw new AppError("invalid", "The current password is wrong.");
  const passwordHash = await hashPassword(input.next);
  await inTransaction(async (session) => {
    await Users.updateOne(
      { _id: account._id },
      { $set: { passwordHash } },
      { session },
    );
    await Sessions.deleteMany({ userId: account._id }, { session });
    await recordAudit(
      user,
      {
        action: "user.password",
        summary: `${user.name} changed their password`,
      },
      session,
    );
  });
  return {};
}
