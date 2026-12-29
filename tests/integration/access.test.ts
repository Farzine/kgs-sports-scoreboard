import { beforeEach, describe, expect, it, vi } from "vitest";
import { DISPLAY_SECTIONS } from "@/lib/constants";
import * as auth from "@/server/auth";
import { listAudit } from "@/server/audit";
import {
  confirmResults,
  createCompetition,
  makeDraw,
  setPublished,
  updateCompetition,
} from "@/server/competitions";
import {
  createEvent,
  deleteEvent,
  featureEvent,
  listEvents,
  updateDisplay,
} from "@/server/events";
import { subscribe } from "@/server/live";
import { finalizeMatch, reopenMatch, startMatch } from "@/server/matches";
import {
  Attempts,
  Events,
  Participants,
  Sessions,
  Users,
} from "@/server/models";
import {
  createParticipant,
  deleteParticipant,
  exportParticipants,
  importParticipants,
  listParticipants,
  updateParticipant,
} from "@/server/participants";
import { getRevision, getSnapshot } from "@/server/public";
import { toId } from "@/server/records";
import { loadCompetitions } from "@/server/views";
import { SPORTS } from "@/sports";
import {
  changePassword,
  createUser,
  listUsers,
  updateUser,
} from "@/server/users";
import {
  admin,
  competitionInput,
  eventInput,
  goals,
  makeUser,
  newCompetition,
  newEvent,
  newPeople,
  setupDatabase,
} from "../helpers/db";

setupDatabase();

const account = {
  email: "Organiser@example.com",
  name: "Organiser",
  password: "correct horse battery",
  role: "event_admin" as const,
  eventIds: [] as string[],
  competitionIds: [] as string[],
};

describe("Signing in", () => {
  beforeEach(async () => {
    await Promise.all([
      Users.deleteMany({}),
      Sessions.deleteMany({}),
      Attempts.deleteMany({}),
    ]);
    await createUser(null, account);
  });

  it("stores neither the password nor the session token", async () => {
    const { token } = await auth.signIn(account.email, account.password, "ip");
    const user = await Users.findOne().select("+passwordHash").lean();
    expect(JSON.stringify(user)).not.toContain(account.password);
    expect(JSON.stringify(await Sessions.find().lean())).not.toContain(token);
    expect(await auth.userForToken(token)).toMatchObject({
      email: "organiser@example.com",
      role: "event_admin",
    });
  });

  it("gives the same answer for a wrong password and an unknown account", async () => {
    const message = (email: string) =>
      auth.signIn(email, "wrong password", "ip").catch((e: Error) => e.message);
    expect(await message(account.email)).toBe(
      await message("nobody@example.com"),
    );
  });

  it("slows down guessing, per person and address", async () => {
    const guess = (address: string) =>
      auth.signIn(account.email, "wrong password", address);
    for (let i = 0; i < 8; i++)
      await expect(guess("bad")).rejects.toMatchObject({ code: "invalid" });
    await expect(
      auth.signIn(account.email, account.password, "bad"),
    ).rejects.toMatchObject({ code: "limited" });
    // The real organiser elsewhere is not locked out.
    await auth.signIn(account.email, account.password, "good");
  });

  it("stops guessing from many addresses at one account", async () => {
    await Attempts.create({
      key: `signin:account:${account.email.toLowerCase()}`,
      count: 50,
      expiresAt: new Date(Date.now() + 60_000),
    });
    await expect(
      auth.signIn(account.email, account.password, "another"),
    ).rejects.toMatchObject({ code: "limited" });
  });

  it("ends sessions on sign-out, expiry, disabling and a new password", async () => {
    const enter = async () =>
      (await auth.signIn(account.email, account.password, "ip")).token;
    const first = await enter();
    await auth.signOut(first);
    expect(await auth.userForToken(first)).toBeNull();

    const second = await enter();
    await Sessions.updateMany({}, { expiresAt: new Date(0) });
    expect(await auth.userForToken(second)).toBeNull();

    const third = await enter();
    const user = (await auth.userForToken(third))!;
    await changePassword(user, {
      current: account.password,
      next: "another long password",
    });
    expect(await auth.userForToken(third)).toBeNull();

    const { token } = await auth.signIn(
      account.email,
      "another long password",
      "ip",
    );
    await updateUser(admin, {
      ...account,
      userId: user.id,
      password: "",
      disabled: true,
    });
    expect(await auth.userForToken(token)).toBeNull();
    await expect(
      auth.signIn(account.email, "another long password", "ip"),
    ).rejects.toMatchObject({ code: "invalid" });
  });
});

describe("Permissions", () => {
  it("keeps every role inside its own event and competition", async () => {
    const [mine, theirs] = [await newEvent(), await newEvent()];
    const cup = await newCompetition(mine, "fifa", "knockout", 4);
    const other = await newCompetition(mine, "fifa", "knockout", 4);
    const foreign = await newCompetition(theirs, "fifa", "knockout", 4);

    const scorer = makeUser({
      role: "scorekeeper",
      eventIds: [mine],
      competitionIds: [cup.id],
    });
    const organiser = makeUser({ role: "event_admin", eventIds: [mine] });
    const viewer = makeUser({ role: "viewer", eventIds: [mine] });
    const denied = { code: "forbidden" };

    // A viewer changes nothing.
    await expect(
      cup.finalize("KO-R1-M1", goals(1, 0), viewer),
    ).rejects.toMatchObject(denied);

    // A scorekeeper enters results, only in the assigned competition.
    await cup.finalize("KO-R1-M1", goals(1, 0), scorer);
    await expect(
      other.finalize("KO-R1-M1", goals(1, 0), scorer),
    ).rejects.toMatchObject(denied);
    // Final results are out of reach for a scorekeeper.
    await expect(
      cup.correct("KO-R1-M1", goals(2, 0), false, scorer),
    ).rejects.toMatchObject(denied);
    const match = await cup.match("KO-R1-M1");
    const target = {
      matchId: match.id,
      version: match.version,
      confirmed: true,
    };
    await expect(reopenMatch(scorer, target)).rejects.toMatchObject(denied);
    await expect(
      setPublished(scorer, { competitionId: cup.id, published: true }),
    ).rejects.toMatchObject(denied);
    await expect(
      importParticipants(scorer, { eventId: mine, text: "name\nEve" }),
    ).rejects.toMatchObject(denied);

    // An event admin runs one event and nothing else.
    await reopenMatch(organiser, target);
    await expect(
      foreign.finalize("KO-R1-M1", goals(1, 0), organiser),
    ).rejects.toMatchObject(denied);
    await expect(
      confirmResults(organiser, { competitionId: foreign.id }),
    ).rejects.toMatchObject(denied);
    await expect(
      makeDraw(organiser, { competitionId: foreign.id, method: "random" }),
    ).rejects.toMatchObject(denied);
    await expect(createEvent(organiser, eventInput)).rejects.toMatchObject(
      denied,
    );
    await expect(
      featureEvent(organiser, { eventId: mine }),
    ).rejects.toMatchObject(denied);
    await expect(listUsers(organiser)).rejects.toMatchObject(denied);
    await expect(
      updateDisplay(organiser, {
        eventId: theirs,
        sections: ["live"],
        seconds: 10,
        message: "",
      }),
    ).rejects.toMatchObject(denied);
    await expect(
      listAudit(organiser, theirs, { kind: "all", person: "", page: 1 }),
    ).rejects.toMatchObject(denied);
    await expect(exportParticipants(organiser, theirs)).rejects.toMatchObject(
      denied,
    );
    expect((await listEvents(organiser)).map((event) => event.id)).toEqual([
      mine,
    ]);
  });

  it("shows email addresses in the audit log to organisers only", async () => {
    const eventId = await newEvent();
    const person = {
      name: "Private Person",
      department: "",
      email: "private@example.com",
      imageUrl: "",
      designation: "",
      status: "registered" as const,
    };
    await createParticipant(admin, { eventId, ...person });
    const row = (await listParticipants(admin, eventId)).participants.find(
      (item) => item.name === person.name,
    )!;
    await updateParticipant(admin, {
      participantId: row.id,
      ...person,
      email: "changed@example.com",
    });
    const log = async (user: auth.CurrentUser) =>
      JSON.stringify(
        await listAudit(user, eventId, { kind: "all", person: "", page: 1 }),
      );
    expect(await log(admin)).toContain("private@example.com");
    const viewer = await makeUser({ role: "viewer", eventIds: [eventId] });
    expect(await log(viewer)).toContain("Private Person");
    expect(await log(viewer)).not.toContain("@example.com");
  });

  it("deletes an event together with its people", async () => {
    const eventId = await newEvent();
    await newPeople(eventId, 2);
    await deleteEvent(admin, { eventId });
    expect(await Participants.countDocuments({ eventId })).toBe(0);
  });

  it("does not let a super admin lock themselves out", async () => {
    await expect(
      updateUser(admin, {
        ...account,
        userId: admin.id,
        password: "",
        disabled: true,
      }),
    ).rejects.toThrow(/your own access/);
  });
});

describe("Public data", () => {
  it("lists sports and competitions by priority, whatever was stored", async () => {
    const eventId = await newEvent();
    // Table tennis is the last one in the event and the last one to start.
    for (const [sport, format, startsAt] of [
      ["darts", "rounds", "2026-12-27T04:00"],
      ["fifa", "knockout", "2026-12-27T05:00"],
      ["table-tennis", "knockout", "2026-12-27T06:00"],
    ] as const)
      await createCompetition(admin, {
        ...competitionInput(eventId, sport, format),
        name: sport,
        startsAt,
      });
    const loaded = await loadCompetitions(eventId, false);
    expect(loaded.map((item) => item.sport)).toEqual([
      "table-tennis",
      "fifa",
      "darts",
    ]);
    const event = (await listEvents(admin)).find((row) => row.id === eventId)!;
    expect(event.sports).toEqual([...SPORTS]);
  });

  it("shows only the featured event and its published competitions", async () => {
    expect(await getSnapshot()).toBeNull();
    expect(await getRevision()).toBe("none");

    const eventId = await newEvent();
    await createParticipant(admin, {
      eventId,
      name: "Private Person",
      department: "QA",
      email: "private@example.com",
      imageUrl: "",
      designation: "",
      status: "confirmed",
    });
    const cup = await newCompetition(eventId, "fifa", "knockout", 4);
    const hidden = await newCompetition(eventId, "chess", "knockout", 4);
    await featureEvent(admin, { eventId });
    expect((await getSnapshot())!.competitions).toEqual([]);

    await setPublished(admin, { competitionId: cup.id, published: true });
    const snapshot = (await getSnapshot())!;
    expect(snapshot.competitions.map((item) => item.id)).toEqual([cup.id]);
    const text = JSON.stringify(snapshot);
    expect(text).not.toContain(hidden.id);
    expect(text).not.toContain("@example.com");
  });

  it("changes the revision with every score", async () => {
    const eventId = await newEvent();
    const cup = await newCompetition(eventId, "fifa", "knockout", 4);
    await setPublished(admin, { competitionId: cup.id, published: true });
    await featureEvent(admin, { eventId });
    const before = await getRevision();
    const match = await cup.match("KO-R1-M1");
    await startMatch(admin, {
      matchId: match.id,
      version: match.version,
      confirmed: false,
    });
    const after = await getRevision();
    expect(after).not.toBe(before);
    const live = (await getSnapshot())!.competitions[0]!.matches.find(
      (row) => row.key === "KO-R1-M1",
    );
    expect(live).toMatchObject({
      status: "live",
      summary: { a: "0", b: "0" },
    });
  });

  it("tells every open page about a score the moment it is saved", async () => {
    const eventId = await newEvent();
    const other = await newEvent();
    const cup = await newCompetition(eventId, "fifa", "knockout", 4);
    await setPublished(admin, { competitionId: cup.id, published: true });
    await featureEvent(admin, { eventId });
    const shown = await getRevision();
    const heard: string[][] = [[], []];
    const leave = heard.map((list) => subscribe((latest) => list.push(latest)));
    // The watch is open once it has reported a change.
    await vi.waitFor(async () => {
      await updateDisplay(admin, {
        eventId,
        sections: ["live"],
        seconds: 12,
        message: "",
      });
      expect(heard[0]).not.toEqual([]);
    });
    const match = await cup.match("KO-R1-M1");
    await startMatch(admin, {
      matchId: match.id,
      version: match.version,
      confirmed: false,
    });
    const latest = await getRevision();
    expect(latest).not.toBe(shown);
    await vi.waitFor(() => {
      expect(heard.map((list) => list.at(-1))).toEqual([latest, latest]);
    });

    // An event that is not on the public site is nobody's business.
    const before = heard[0]!.length;
    await updateDisplay(admin, {
      eventId: other,
      sections: ["live"],
      seconds: 12,
      message: "",
    });
    leave[0]!();
    await startMatch(admin, {
      matchId: (await cup.match("KO-R1-M2")).id,
      version: 0,
      confirmed: false,
    });
    const end = await getRevision();
    await vi.waitFor(() => expect(heard[1]!.at(-1)).toBe(end));
    expect(heard[0]).toHaveLength(before);
    leave[1]!();
  });

  it("still reads events that were saved with the overall ranking", async () => {
    const eventId = await newEvent();
    await featureEvent(admin, { eventId });
    const save = (sections: string[]) =>
      Events.collection.updateOne(
        { _id: toId(eventId) },
        {
          $set: {
            leaderboard: { enabled: true },
            "display.sections": sections,
          },
          $inc: { revision: 1 },
        },
      );
    const shown = async () => (await getSnapshot())!.event.display.sections;
    await save(["winners", "leaderboard", "live"]);
    expect(await shown()).toEqual(["winners", "live"]);
    // A television that only showed the ranking shows everything else.
    await save(["leaderboard"]);
    expect(await shown()).toEqual([...DISPLAY_SECTIONS]);
  });

  it("names the champion of an event only after results are confirmed", async () => {
    const eventId = await newEvent();
    const cup = await newCompetition(eventId, "fifa", "knockout", 2);
    await setPublished(admin, { competitionId: cup.id, published: true });
    await featureEvent(admin, { eventId });
    const match = await cup.match("KO-R1-M1");
    await finalizeMatch(admin, {
      matchId: match.id,
      version: match.version,
      score: goals(0, 1),
      confirmed: false,
    });
    const shown = async () => (await getSnapshot())!.competitions[0]!;
    expect((await shown()).status).not.toBe("completed");
    await confirmResults(admin, { competitionId: cup.id });
    const { status, placements, entries } = await shown();
    const name = (id: string) => entries.find((item) => item.id === id)!.name;
    expect(status).toBe("completed");
    expect(placements.map((row) => [row.place, name(row.entryId)])).toEqual([
      [1, "Player 02"],
      [2, "Player 01"],
    ]);
  });
});

describe("Participants", () => {
  it("imports a CSV file and explains skipped lines", async () => {
    const eventId = await newEvent();
    const result = await importParticipants(admin, {
      eventId,
      text: [
        // A column the app does not know, here the team, is left out.
        "Name,Department,Email,Designation,Team",
        '"Rahman, Ayesha",iOS,ayesha@example.com,"Lead, iOS",Falcons',
        "Karim Uddin,QA,,,falcons",
        "Karim Uddin,QA,,",
        "X,QA,,",
        "Nadia Islam,Web,not-an-email,",
      ].join("\n"),
    });
    expect(result.added).toBe(2);
    expect(result.skipped).toEqual([
      expect.stringMatching(/^Line 4: Karim Uddin is already/),
      expect.stringMatching(/^Line 5: Enter a name/),
      expect.stringMatching(/^Line 6: Enter a valid email/),
    ]);
    const { participants } = await listParticipants(admin, eventId);
    expect(participants).toMatchObject([
      { name: "Karim Uddin", designation: "" },
      { name: "Rahman, Ayesha", designation: "Lead, iOS" },
    ]);
    expect(await exportParticipants(admin, eventId)).toContain(
      '"Rahman, Ayesha",iOS,"Lead, iOS",ayesha@example.com,registered,',
    );
  });

  it("lists people from before there were designations", async () => {
    const eventId = await newEvent();
    await Participants.collection.insertOne({
      eventId: toId(eventId),
      name: "Early Bird",
      department: "Web",
      email: "",
      imageUrl: "",
      teamId: null,
      status: "registered",
    });
    const { participants } = await listParticipants(admin, eventId);
    expect(participants).toMatchObject([
      { name: "Early Bird", designation: "" },
    ]);
  });

  it("deletes someone only when they are in no competition", async () => {
    const eventId = await newEvent();
    const [spare] = await newPeople(eventId, 1);
    await deleteParticipant(admin, { participantId: spare! });
    await newCompetition(eventId, "chess", "knockout", 2);
    const { participants } = await listParticipants(admin, eventId);
    await expect(
      deleteParticipant(admin, { participantId: participants[0]!.id }),
    ).rejects.toThrow(/withdrawn/);
  });

  it("rejects a changed competition with a made-up format", async () => {
    const eventId = await newEvent();
    const cup = await newCompetition(eventId, "chess", "knockout", 2);
    const { competitionInput } = await import("../helpers/db");
    const {
      eventId: _,
      sport: __,
      ...input
    } = competitionInput(eventId, "chess", "rounds");
    await expect(
      updateCompetition(admin, { competitionId: cup.id, ...input }),
    ).rejects.toThrow(/cannot be played/);
  });
});
