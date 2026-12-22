// Blocks edits to old_version/. Exit code 2 stops the tool call.
import { readFileSync } from "node:fs";
import path from "node:path";

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const { tool_input: input = {} } = JSON.parse(readFileSync(0, "utf8"));
const relative = path.relative(root, path.resolve(root, input.file_path ?? ""));

if (relative.split(path.sep)[0] === "old_version") {
  console.error("old_version/ is a read-only reference. Do not change it.");
  process.exit(2);
}
