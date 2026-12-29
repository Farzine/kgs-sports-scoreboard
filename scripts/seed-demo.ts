/**
 * Fills a database with a fictional event. Run: npm run seed:demo
 *
 * Everything belongs to one event with the slug "demo", which is replaced on
 * every run. Other events are left alone. The script refuses to write to a
 * remote database unless it gets --allow-remote.
 */
import mongoose from "mongoose";
import { sports, type Format, type Side, type Sport } from "@/sports";
import { addPoint, type TableTennisRules } from "@/sports/table-tennis";
import {
  addVisit,
  dartsMatchWinner,
  legsWon,
  playX01,
  type DartsRules,
  type DartsScore,
} from "@/sports/darts";
import { toLocalInput } from "@/lib/time";
import type { CurrentUser } from "@/server/auth";
import {
  addEntries,
  addPair,
  confirmResults,
  createCompetition,
  decideTie,
  fillSchedule,
  makeDraw,
  setPublished,
} from "@/server/competitions";
import { connect } from "@/server/db";
import { createEvent, featureEvent } from "@/server/events";
import {
  finalizeMatch,
  saveEntry,
  saveScore,
  startMatch,
} from "@/server/matches";
import {
  Audits,
  Competitions,
  Entries,
  Events,
  Matches,
  Participants,
  Teams,
} from "@/server/models";
import { importParticipants } from "@/server/participants";
import { toId, toMatchRow, type MatchRow } from "@/server/records";
import { defaultStructure, type Structure } from "@/tournament/types";
import { loadCompetitions } from "@/server/views";

const TIMEZONE = "Asia/Dhaka";
const SLUG = "demo";

const organiser: CurrentUser = {
  id: String(new mongoose.Types.ObjectId()),
  name: "Demo setup",
  email: "",
  role: "super_admin",
  eventIds: [],
  competitionIds: [],
};

// Invented people. Any likeness to colleagues is a coincidence.
const PEOPLE = `
Arif Chowdhury, iOS          | Nabila Rahim, Design        | Tanvir Hasan, Android
Sadia Karim, Web             | Rezaul Haque, iOS           | Farhana Mitu, QA
Imtiaz Alam, Web             | Shuvo Dutta, Android        | Maliha Noor, Design
Zahid Rana, QA               | Priya Saha, iOS             | Omar Siddique, Web
Lamia Tasnim, Android        | Rakib Hossain, iOS          | Sumaiya Akter, HR
Fahim Shahriar, Web          | Tasnia Zaman, QA            | Nayeem Kabir, Android
Ishrat Jahan, Design         | Mehedi Bappy, iOS           | Anika Sultana, Web
Saif Mahmud, Android         | Rumana Yasmin, HR           | Joy Barua, iOS
Tahsin Morshed, QA           | Nusrat Lopa, Web            | Kamrul Islam, Android
Orin Shafiq, Design          | Hasib Rahman Khandaker, iOS | Mim Chakma, QA
Dipto Roy, Web               | Sabrina Huq, HR
`
  .split(/[|\n]/)
  .map((cell) => cell.trim())
  .filter(Boolean)
  .map((cell) => cell.split(",").map((part) => part.trim()));

// The same numbers on every run, so screenshots can be compared.
let state = 20261230;
function random() {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
}
const between = (low: number, high: number) =>
  low + Math.floor(random() * (high - low + 1));
const either = <T>(items: readonly T[]) => items[between(0, items.length - 1)]!;

function guardTarget() {
  const { MONGODB_URI: uri, NODE_ENV } = process.env;
  if (!uri) throw new Error("Set MONGODB_URI first. See .env.example.");
  const local = /@?(127\.0\.0\.1|localhost|\[::1\])[:/,]/.test(uri);
  if (
    NODE_ENV === "production" ||
    (!local && !process.argv.includes("--allow-remote"))
  )
    throw new Error(
      "This is not a local database. Demo data belongs in a separate database. Add --allow-remote if you are sure.",
    );
}

async function removeOldDemo() {
  const old = await Events.findOne({ slug: SLUG }).lean();
  if (!old) return;
  const scope = { eventId: old._id };
  for (const model of [
    Matches,
    Entries,
    Competitions,
    Participants,
    Teams,
    Audits,
  ])
    await (model as mongoose.Model<unknown>).deleteMany(scope);
  await Events.deleteOne({ _id: old._id });
}

const minutesAgo = (minutes: number) =>
  toLocalInput(new Date(Date.now() - minutes * 60_000), TIMEZONE);

async function main() {
  guardTarget();
  await connect();
  await removeOldDemo();

  const { id: eventId } = await createEvent(organiser, {
    title: "Kite Championship 2026",
    description:
      "One day, five sports, one champion. Demo data with invented players.",
    date: minutesAgo(0).slice(0, 10),
    timezone: TIMEZONE,
    venue: "Kite Games Studio, Dhaka",
    status: "live",
    sports: ["fifa", "chess", "nfs", "darts", "table-tennis"],
  });
  await Events.updateOne({ _id: toId(eventId) }, { slug: SLUG });
  await importParticipants(organiser, {
    eventId,
    text: [
      "name,department,status",
      ...PEOPLE.map((person) => `${person.join(",")},confirmed`),
    ].join("\n"),
  });
  const people = (
    await Participants.find({ eventId: toId(eventId) })
      .sort({ _id: 1 })
      .lean()
  ).map((person) => String(person._id));
  // 32 and 3 share no factor, so nobody is picked twice.
  const pick = (count: number, skip: number) =>
    Array.from({ length: count }, (_, i) => people[(skip + i * 3) % 32]!);

  async function competition(
    sport: Sport,
    format: Format,
    name: string,
    options: {
      players?: string[];
      pairs?: [string, string][];
      structure?: Partial<Structure>;
      rules?: object;
      venue: string;
      venues: string[];
      minutes: number;
      startedAgo: number;
    },
  ) {
    const { id } = await createCompetition(organiser, {
      eventId,
      sport,
      format,
      name,
      description: "",
      venue: options.venue,
      startsAt: minutesAgo(options.startedAgo),
      matchMinutes: options.minutes,
      entryKind: options.pairs ? "pair" : "solo",
      allowRepeatEntries: false,
      rules: { ...sports[sport].defaultRules, ...options.rules },
      structure: {
        ...defaultStructure(sports[sport].points, [
          ...sports[sport].tiebreakers,
        ]),
        ...options.structure,
      },
    });
    if (options.players)
      await addEntries(organiser, {
        competitionId: id,
        participantIds: options.players,
      });
    for (const pair of options.pairs ?? [])
      await addPair(organiser, {
        competitionId: id,
        participantIds: pair,
        label: "",
      });
    await makeDraw(organiser, { competitionId: id, method: "seeded" });
    await fillSchedule(organiser, {
      competitionId: id,
      start: minutesAgo(options.startedAgo),
      minutes: options.minutes,
      venues: options.venues,
    });
    await setPublished(organiser, { competitionId: id, published: true });
    console.log(`  ${name}`);
    return id;
  }

  const rows = async (id: string) =>
    (
      await Matches.find({ competitionId: toId(id) })
        .sort({ round: 1, position: 1 })
        .lean()
    ).map(toMatchRow);
  const target = (match: MatchRow) => ({
    matchId: match.id,
    version: match.version,
  });
  const play = (match: MatchRow, score: unknown) =>
    finalizeMatch(organiser, { ...target(match), score, confirmed: false });
  async function live(match: MatchRow, score: unknown) {
    await startMatch(organiser, { ...target(match), confirmed: false });
    const [{ version }] = [
      toMatchRow((await Matches.findById(match.id).lean())!),
    ];
    await saveScore(organiser, {
      matchId: match.id,
      version,
      score,
      confirmed: false,
    });
  }
  /** Settles complete ties in seeding order, as an organiser would by lot. */
  async function settleTies(id: string) {
    const [view] = (await loadCompetitions(eventId, false)).filter(
      (item) => item.id === id,
    );
    for (const tie of view!.ties)
      await decideTie(organiser, {
        competitionId: id,
        key: tie.key,
        entryIds: tie.entryIds,
        confirmed: false,
      });
  }

  const turn = () =>
    either([26, 41, 45, 60, 60, 81, 85, 100, 140, 180, 57, 43]);

  // Darts 301: a small finished knockout with full scores.
  const x01 = await competition("darts", "knockout", "Darts 301 cup", {
    players: pick(8, 5),
    rules: { bestOfLegs: 3, start: 301 },
    venue: "Lounge",
    venues: ["Oche 2"],
    minutes: 15,
    startedAgo: 240,
  });
  const dartsRules: DartsRules = {
    ...(sports.darts.defaultRules as DartsRules),
    scoring: "x01",
  };
  const x01Score = () => {
    let score: DartsScore = { legs: [] };
    while (!dartsMatchWinner(score, dartsRules)) {
      let side = either(["a", "b"] as const);
      const leg = score.legs.length;
      while (
        legsWon(score, dartsRules).a + legsWon(score, dartsRules).b ===
        leg
      ) {
        const thrown = score.legs[leg]?.[side] ?? [];
        const { remaining } = playX01(thrown, dartsRules);
        const finish = remaining <= 100 && random() < 0.5;
        const thrownNow = turn();
        // 26 may be too much near the end. Then the player goes bust.
        const scored = finish
          ? remaining
          : thrownNow < remaining
            ? thrownNow
            : 26;
        score = addVisit(score, side, scored, dartsRules);
        side = side === "a" ? "b" : "a";
      }
    }
    return score;
  };
  for (const { key } of await rows(x01)) {
    const match = (await rows(x01)).find((row) => row.key === key)!;
    await play(match, x01Score());
  }
  await confirmResults(organiser, { competitionId: x01 });

  // FIFA: groups done, quarter-finals done, one semi-final running.
  const fifaScore = (knockout: boolean) => {
    const goals = { a: between(0, 4), b: between(0, 3) };
    const pens =
      knockout && goals.a === goals.b ? { a: 4, b: between(2, 3) } : null;
    return { goals, extra: null, pens };
  };
  const fifa = await competition("fifa", "groups_knockout", "FIFA singles", {
    players: pick(16, 0),
    venue: "Game room",
    venues: ["Console 1", "Console 2"],
    minutes: 12,
    startedAgo: 200,
  });
  for (const match of await rows(fifa))
    if (match.stage === "group") await play(match, fifaScore(false));
  await settleTies(fifa);
  for (const match of await rows(fifa))
    if (match.key.startsWith("KO-R1")) await play(match, fifaScore(true));
  const semi = (await rows(fifa)).find((match) => match.key === "KO-R2-M1")!;
  await live(semi, { goals: { a: 2, b: 1 }, extra: null, pens: null });

  // Chess: three Swiss rounds done, the fourth being played.
  const chess = await competition("chess", "swiss", "Chess rapid", {
    players: pick(12, 1),
    structure: { swissRounds: 5 },
    venue: "Library",
    venues: ["Board 1", "Board 2", "Board 3", "Board 4", "Board 5", "Board 6"],
    minutes: 25,
    startedAgo: 85,
  });
  const PGN =
    "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7 1-0";
  for (let round = 1; round <= 4; round++) {
    const matches = (await rows(chess)).filter(
      (match) => match.round === round && match.result?.type !== "bye",
    );
    for (const [index, match] of matches.entries()) {
      const score = {
        white: either(["a", "b"] as const),
        result: either(["white", "white", "black", "black", "draw"] as const),
        tiebreak: null,
        pgn: index === 0 ? PGN : "",
        link: "",
      };
      if (round < 4 || index === 0) await play(match, score);
      else if (index < 4)
        await live(match, { ...score, result: null, pgn: "" });
    }
  }

  // Need for Speed: qualifying done, second round half complete.
  const CARS = [
    "BMW M3 GTR",
    "Porsche 911 RSR",
    "Nissan GT-R",
    "Lamborghini Huracán",
  ];
  const run = (base: number) => {
    const timeMs = base + between(0, 9000);
    const vehicle = either(CARS);
    if (random() < 0.07)
      return {
        status: "dnf",
        timeMs: null,
        penaltyMs: 0,
        bestLapMs: null,
        vehicle,
      };
    return {
      status: "finished",
      timeMs,
      penaltyMs: random() < 0.15 ? 2000 : 0,
      bestLapMs: Math.round(timeMs / 3) - between(200, 1500),
      vehicle,
    };
  };
  const enter = async (
    match: MatchRow,
    data: (index: number) => unknown,
    count = match.field.length,
  ) => {
    for (const [index, slot] of match.field.slice(0, count).entries())
      await saveEntry(organiser, {
        matchId: match.id,
        entryId: slot.entryId,
        version: slot.version,
        data: data(index),
      });
  };
  const close = async (id: string, key: string) => {
    const match = (await rows(id)).find((row) => row.key === key)!;
    await play(match, undefined);
  };
  const nfs = await competition("nfs", "rounds", "Need for Speed time trial", {
    players: pick(14, 2),
    rules: { track: "Harbour loop", laps: 3 },
    structure: { cut: { mode: "percent", value: 50 }, finalSize: 4 },
    venue: "Racing corner",
    venues: ["Rig 1"],
    minutes: 45,
    startedAgo: 70,
  });
  await enter((await rows(nfs))[0]!, () => run(98_000));
  await close(nfs, "RD-R1-H1-T1");
  await enter(
    (await rows(nfs)).find((match) => match.round === 2)!,
    () => run(95_500),
    5,
  );

  // Darts: 32 players, half of them out, second round under way.
  const darts = await competition("darts", "rounds", "Darts knockdown", {
    players: people,
    structure: { cut: { mode: "percent", value: 50 }, finalSize: 4 },
    venue: "Lounge",
    venues: ["Oche 1"],
    minutes: 50,
    startedAgo: 75,
  });
  await enter((await rows(darts))[0]!, () =>
    random() < 0.05
      ? { turns: [], absent: true }
      : { turns: [turn(), turn(), turn()], absent: false },
  );
  await close(darts, "RD-R1-H1-T1");
  await enter(
    (await rows(darts)).find((match) => match.round === 2)!,
    (index) => ({
      turns: Array.from({ length: index < 7 ? 3 : 1 }, turn),
      absent: false,
    }),
    9,
  );

  // Table tennis: one bracket running, one finished doubles group.
  const game = (winner: Side) => {
    const low = between(3, 11);
    const [high, other] = low >= 10 ? [low + 2, low] : [11, low];
    return winner === "a" ? { a: high, b: other } : { a: other, b: high };
  };
  const ttScore = (bestOf: number) => {
    const need = Math.ceil(bestOf / 2);
    const won = { a: 0, b: 0 };
    const games = [];
    while (won.a < need && won.b < need) {
      const winner: Side = random() < 0.58 ? "a" : "b";
      won[winner]++;
      games.push(game(winner));
    }
    return { games };
  };
  const singles = await competition(
    "table-tennis",
    "knockout",
    "Table tennis singles",
    {
      players: pick(16, 1),
      rules: { bestOf: 5 },
      venue: "Rooftop",
      venues: ["Table 1", "Table 2"],
      minutes: 15,
      startedAgo: 95,
    },
  );
  for (const match of await rows(singles))
    if (match.round === 1) await play(match, ttScore(5));
  const quarters = (await rows(singles)).filter((match) => match.round === 2);
  for (const match of quarters.slice(0, 2)) await play(match, ttScore(5));
  let rally = {
    games: [
      { a: 11, b: 8 },
      { a: 9, b: 11 },
    ],
  };
  const rallyRules: TableTennisRules = { bestOf: 5, pointsToWin: 11, winBy: 2 };
  for (const side of "aabababbaabababab")
    rally = addPoint(rally, side as Side, rallyRules);
  await live(quarters[2]!, rally);

  const doubles = await competition(
    "table-tennis",
    "round_robin",
    "Table tennis doubles",
    {
      pairs: [0, 1, 2, 3].map((i) => [people[i * 2 + 4]!, people[i * 2 + 5]!]),
      venue: "Rooftop",
      venues: ["Table 3"],
      minutes: 15,
      startedAgo: 260,
    },
  );
  for (const match of await rows(doubles)) await play(match, ttScore(3));
  await settleTies(doubles);
  await confirmResults(organiser, { competitionId: doubles });

  // Chess again, as a double elimination with the upper final still to come.
  // It is last, so that the results above stay as they are.
  const blitz = await competition("chess", "knockout", "Chess blitz cup", {
    players: pick(8, 3),
    structure: { elimination: "double" },
    venue: "Library",
    venues: ["Board 7", "Board 8"],
    minutes: 10,
    startedAgo: 60,
  });
  for (const { key, round } of await rows(blitz)) {
    if (round > 3) continue;
    const match = (await rows(blitz)).find((row) => row.key === key)!;
    await play(match, {
      white: "a",
      result: either(["white", "black"] as const),
      tiebreak: null,
      pgn: "",
      link: "",
    });
  }

  // Need for Speed in groups: six in round 1, then four, two and the final.
  const cup = await competition("nfs", "rounds", "NFS group cup", {
    players: pick(24, 4),
    structure: {
      cut: { mode: "groups", ...sports.nfs.groupRounds! },
      cutTies: "decider",
    },
    venue: "Racing corner",
    venues: ["Rig 2", "Rig 3"],
    minutes: 10,
    startedAgo: 40,
  });
  for (const { key } of await rows(cup)) {
    await enter(
      (await rows(cup)).find((row) => row.key === key)!,
      () => run(97_000),
    );
    await close(cup, key);
  }
  await settleTies(cup);
  const [opener] = (await rows(cup)).filter((match) => match.round === 2);
  await enter(opener!, () => run(96_000));
  await close(cup, opener!.key);

  const featured = await Events.exists({ featured: true });
  if (!featured) await featureEvent(organiser, { eventId });
  console.log(
    featured
      ? "Demo event ready. Another event is on the public site. Switch in Admin, Events."
      : "Demo event ready and shown on the public site.",
  );
}

try {
  await main();
} catch (error) {
  console.error(
    (error as Error).message,
    (error as { details?: string[] }).details ?? "",
  );
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
