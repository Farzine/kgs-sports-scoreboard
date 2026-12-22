/** Creates the first super admin. Run: npm run admin:create */
import { createInterface } from "node:readline/promises";
import mongoose from "mongoose";
import { connect } from "@/server/db";
import { createUser, createUserSchema } from "@/server/users";

const rl = createInterface({ input: process.stdin, output: process.stdout });
const ask = async (name: string, question: string) =>
  process.env[name] || (await rl.question(question)).trim();

/** Reads a line without showing it. */
async function askSecret(name: string, question: string) {
  if (process.env[name]) return process.env[name];
  process.stdout.write(question);
  const output = rl as unknown as { _writeToOutput: (text: string) => void };
  const write = output._writeToOutput;
  output._writeToOutput = () => {};
  const answer = await rl.question("");
  output._writeToOutput = write;
  process.stdout.write("\n");
  return answer;
}

try {
  await connect();
  // Easy to mix up: .env.local may point to the real event.
  const { host, name } = mongoose.connection;
  console.log(
    `This creates a super admin in the database "${name}" on ${host}.`,
  );
  if ((await ask("ADMIN_CONFIRM", "Type yes to continue: ")) !== "yes")
    throw new Error("Nothing was created.");
  const input = createUserSchema.safeParse({
    name: await ask("ADMIN_NAME", "Name: "),
    email: await ask("ADMIN_EMAIL", "Email: "),
    password: await askSecret(
      "ADMIN_PASSWORD",
      "Password (at least 12 characters): ",
    ),
    role: "super_admin",
    eventIds: [],
    competitionIds: [],
  });
  if (!input.success) throw new Error(input.error.issues[0]!.message);
  await createUser(null, input.data);
  console.log(`Created the super admin ${input.data.email}.`);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  rl.close();
  await mongoose.disconnect();
}
