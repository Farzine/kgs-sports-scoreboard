import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { correctCsv, correctCsvSchema } from "@/server/correct-csv";
import { importParticipants, listParticipants } from "@/server/participants";
import { admin, makeUser, newEvent, setupDatabase } from "../helpers/db";

setupDatabase();

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("OPENROUTE_API_KEY", "test-key");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  fetchMock.mockReset();
});

const person = (line: number, name: string, rest: object = {}) => ({
  line,
  name,
  department: "",
  email: "",
  team: "",
  status: "registered",
  ...rest,
});
const answer = (content: unknown, finish_reason = "stop") =>
  Response.json({
    choices: [{ finish_reason, message: { content: JSON.stringify(content) } }],
  });

it("returns corrected people, shows what changed and saves nothing", async () => {
  const eventId = await newEvent();
  await importParticipants(admin, {
    eventId,
    text: "name,department,team\nEarly Bird,Design,Red kites",
  });
  fetchMock.mockResolvedValue(
    answer({
      people: [
        person(3, "Nadia Islam", {
          department: "Design",
          email: "nadia@example.com",
          team: "Red kites",
          status: "confirmed",
        }),
        person(4, "Karim Uddin", { department: "QA" }),
        person(5, "Omar Faruk"),
        person(7, "Rafi Khan", { department: "Falcons", team: "Web" }),
        // Not a line of the file, and a value the import would refuse.
        person(99, "Made Up"),
        person(6, "Lina Das", { email: "not-an-address" }),
      ],
    }),
  );
  const result = await correctCsv(admin, {
    eventId,
    text: [
      "\uFEFFFull name;Dept;Mail;Team;Coming",
      ";;;;",
      "NADIA ISLAM;design;nadia@example,com;red kite;yes",
      "Karim Uddin;QA;;;",
      "Omar Faruk;;01711 000000;;",
      "Lina Das;;not-an-address;;",
      "Rafi Khan;Web;;Falcons;",
    ].join("\r\n"),
  });

  expect(result.people).toMatchObject([
    {
      line: 3,
      name: "Nadia Islam",
      changed: true,
      original: "NADIA ISLAM;design;nadia@example,com;red kite;yes",
    },
    { line: 4, name: "Karim Uddin", changed: false },
    // Dropping something counts as a change too.
    { line: 5, name: "Omar Faruk", changed: true },
    // Swapped columns hold the same text, so a person needs the line to see it.
    { line: 7, changed: false, original: "Rafi Khan;Web;;Falcons;" },
  ]);
  expect(result.leftOut).toEqual([
    { line: 1, text: "Full name;Dept;Mail;Team;Coming" },
    { line: 6, text: "Lina Das;;not-an-address;;" },
  ]);
  const { participants } = await listParticipants(admin, eventId);
  expect(participants.map(({ name }) => name)).toEqual(["Early Bird"]);

  const [url, init] = fetchMock.mock.calls[0]!;
  expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
  expect(init!.headers).toMatchObject({ Authorization: "Bearer test-key" });
  const body = JSON.parse(String(init!.body));
  expect(body.provider).toEqual({
    require_parameters: true,
    data_collection: "deny",
  });
  expect(JSON.parse(body.messages[1].content)).toMatchObject({
    departments: ["Design"],
    teams: ["Red kites"],
    lines: expect.arrayContaining(["4: Karim Uddin;QA;;;"]),
  });
});

it("names the line of the file when a corrected person is skipped", async () => {
  const eventId = await newEvent();
  const text = "name\nNadia Islam\nNadia Islam";
  const result = await importParticipants(admin, {
    eventId,
    text,
    lines: [4, 9],
  });
  expect(result).toEqual({
    added: 1,
    skipped: ["Line 9: Nadia Islam is already registered."],
  });
});

it("asks nobody without permission, a key or a file of the right size", async () => {
  const eventId = await newEvent();
  const input = { eventId, text: "name\nNadia Islam" };
  const scorer = makeUser({ role: "scorekeeper", eventIds: [eventId] });
  await expect(correctCsv(scorer, input)).rejects.toMatchObject({
    code: "forbidden",
  });
  const long = "Nadia Islam\n".repeat(201);
  await expect(correctCsv(admin, { eventId, text: long })).rejects.toThrow(
    /200 lines/,
  );
  await expect(correctCsv(admin, { eventId, text: ";;\n" })).rejects.toThrow(
    /empty/,
  );
  expect(
    correctCsvSchema.safeParse({ eventId, text: "x".repeat(40_001) }).success,
  ).toBe(false);
  vi.stubEnv("OPENROUTE_API_KEY", "");
  await expect(correctCsv(admin, input)).rejects.toThrow(/OPENROUTE_API_KEY/);
  expect(fetchMock).not.toHaveBeenCalled();
});

it.each([
  ["a cut-off answer", () => answer({ people: [] }, "length"), /no complete/],
  [
    "an error with status 200",
    () => Response.json({ error: { code: 502, message: "down" } }),
    /no complete/,
  ],
  ["an answer in another form", () => answer({ rows: [] }), /no complete/],
  ["no JSON", () => new Response("<html>"), /no complete/],
  [
    "a refused key",
    () => Response.json({ error: { message: "no" } }, { status: 401 }),
    /does not accept the key/,
  ],
  [
    "a request no provider can take",
    () => Response.json({ error: { message: "no" } }, { status: 503 }),
    /refused the request \(503\)/,
  ],
  [
    "an empty account",
    () => Response.json({ error: { message: "no" } }, { status: 402 }),
    /no credit/,
  ],
])("explains %s", async (_, response, message) => {
  const eventId = await newEvent();
  fetchMock.mockImplementation(async () => response());
  await expect(
    correctCsv(admin, { eventId, text: "name\nNadia Islam" }),
  ).rejects.toThrow(message);
});

it("explains a failed connection", async () => {
  const eventId = await newEvent();
  fetchMock.mockRejectedValue(new TypeError("fetch failed"));
  await expect(
    correctCsv(admin, { eventId, text: "name\nNadia Islam" }),
  ).rejects.toThrow(/no complete/);
});
