// Formats the file that was just edited. Never fails the edit.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const { tool_input: input = {} } = JSON.parse(readFileSync(0, "utf8"));
const file = path.resolve(root, input.file_path ?? "");
const inside = !path.relative(root, file).startsWith("..");

if (inside && /\.(tsx?|mjs|css|json|md)$/.test(file)) {
  try {
    execFileSync(
      path.join(root, "node_modules/.bin/prettier"),
      ["--write", "--log-level", "silent", file],
      { cwd: root, stdio: "ignore" },
    );
  } catch {
    // A file that does not parse yet is left as it is.
  }
}
