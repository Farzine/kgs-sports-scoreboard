import { inText } from "@/lib/utils";
import type { CompetitionView } from "@/server/views";

/** Everything that waits for an organiser, most urgent first. */
export function attention(competitions: CompetitionView[]) {
  return competitions.flatMap((competition) => {
    const { id, name, status, published, matches, entries } = competition;
    if (status === "completed") return [];
    const results = `/admin/results#${id}`;
    const setup = `/admin/competitions/${id}`;
    return [
      ...competition.ties.map((tie) => ({
        text: `${name}: settle the tie in ${inText(tie.label)}`,
        href: results,
      })),
      ...(competition.decided
        ? [{ text: `${name}: confirm the final results`, href: results }]
        : []),
      ...(status === "setup" && entries.length > 1
        ? [
            {
              text: `${name}: make the draw for ${entries.length} entries`,
              href: setup,
            },
          ]
        : []),
      ...(matches.length && !published
        ? [{ text: `${name}: drawn, but hidden from the public`, href: setup }]
        : []),
    ];
  });
}
