import "server-only";
import {
  createHash,
  randomBytes,
  scrypt,
  timingSafeEqual,
  type ScryptOptions,
} from "node:crypto";
import type { Role } from "@/lib/constants";
import { connect } from "./db";
import { AppError } from "./errors";
import { Attempts, Sessions, Users, type UserDoc } from "./models";

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  eventIds: string[];
  /** For scorekeepers. Empty means every competition in their events. */
  competitionIds: string[];
}

export const SESSION_HOURS = 24;

const SCRYPT: ScryptOptions = {
  N: 2 ** 17,
  r: 8,
  p: 1,
  maxmem: 256 * 1024 * 1024,
};

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password.normalize("NFKC"), salt, 32, SCRYPT, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  );

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `${salt.toString("base64")}:${key.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [salt, key] = stored.split(":").map((x) => Buffer.from(x, "base64"));
  return timingSafeEqual(await derive(password, salt!), key!);
}

const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

const WINDOW_MS = 15 * 60 * 1000;

/** Counts an attempt and throws once the limit for this window is passed. */
export async function limitAttempts(key: string, limit: number) {
  const now = new Date();
  const attempt = await Attempts.findOneAndUpdate(
    { key },
    [
      {
        $set: {
          count: {
            $cond: [{ $gt: ["$expiresAt", now] }, { $add: ["$count", 1] }, 1],
          },
          expiresAt: {
            $cond: [
              { $gt: ["$expiresAt", now] },
              "$expiresAt",
              new Date(now.getTime() + WINDOW_MS),
            ],
          },
        },
      },
    ],
    { upsert: true, returnDocument: "after", updatePipeline: true },
  ).lean();
  if (attempt!.count > limit)
    throw new AppError(
      "limited",
      "Too many attempts. Wait 15 minutes and try again.",
    );
}

// Compared against when the account does not exist, so both cases take as long.
let decoy: Promise<string> | undefined;

export async function signIn(
  email: string,
  password: string,
  address: string,
): Promise<{ token: string; expiresAt: Date; user: CurrentUser }> {
  await connect();
  const normalised = email.trim().toLowerCase();
  const pair = `signin:${address}:${normalised}`;
  await limitAttempts(`signin:${address}`, 40);
  await limitAttempts(pair, 8);
  // Many addresses guessing one account. Higher, so that a single address
  // cannot lock somebody out.
  await limitAttempts(`signin:account:${normalised}`, 50);

  const user = await Users.findOne({ email: normalised, disabled: false })
    .select("+passwordHash")
    .lean();
  decoy ??= hashPassword(randomBytes(16).toString("hex"));
  const valid = await verifyPassword(
    password,
    user?.passwordHash ?? (await decoy),
  );
  if (!user || !valid)
    throw new AppError("invalid", "The email address or password is wrong.");

  await Attempts.deleteOne({ key: pair });
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 3_600_000);
  await Sessions.create({
    tokenHash: hashToken(token),
    userId: user._id,
    expiresAt,
  });
  return { token, expiresAt, user: toCurrentUser(user) };
}

export async function userForToken(
  token: string | undefined,
): Promise<CurrentUser | null> {
  if (!token) return null;
  await connect();
  // Every admin page and every score starts here, so it is one round trip.
  const [found] = await Sessions.aggregate<{ user: UserDoc }>([
    {
      $match: {
        tokenHash: hashToken(token),
        expiresAt: { $gt: new Date() },
      },
    },
    {
      $lookup: {
        from: Users.collection.name,
        localField: "userId",
        foreignField: "_id",
        pipeline: [
          { $match: { disabled: false } },
          { $project: { passwordHash: 0 } },
        ],
        as: "user",
      },
    },
    { $unwind: "$user" },
  ]);
  return found ? toCurrentUser(found.user) : null;
}

export async function signOut(token: string | undefined) {
  if (!token) return;
  await connect();
  await Sessions.deleteOne({ tokenHash: hashToken(token) });
}

function toCurrentUser(user: UserDoc): CurrentUser {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    eventIds: user.eventIds.map(String),
    competitionIds: user.competitionIds.map(String),
  };
}
