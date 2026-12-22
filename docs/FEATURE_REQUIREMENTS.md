# Feature requirements

## Who it is for

- **Spectators** open the site or look at an office screen. No account.
- **Organisers** run the event from a laptop or tablet, often while a match is being played.

## Competition formats

| Sport        | Formats                                                             | A score is                                                                        |
| ------------ | ------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| FIFA         | Groups and knockout, knockout, round robin                          | Goals, optional extra time, optional penalties                                    |
| Chess        | Swiss, round robin, knockout                                        | White wins, black wins, draw or abandoned. Knockout draws need a tie-break winner |
| NFS          | Time trial and heats, elimination rounds, head to head knockout     | Race time, penalty, best lap, and finished, DNF or DSQ                            |
| Darts        | Elimination rounds (points, 301 or 501), knockout (301 or 501 legs) | Turn scores                                                                       |
| Table tennis | Groups and knockout, knockout, round robin. Singles or doubles      | Points in each game                                                               |

A new sport is a new engine folder, a score form and a score display. Events, scheduling, progression, audit and live updates are shared.

## Must have

1. Organisers can run a whole event: event, participants, teams, competitions, draw, schedule, scores, results, champions, display screen.
2. Finalising a result updates standings and moves qualifiers on, on the server, in one step.
3. Correcting a result repairs everything that depended on it. If later scores would be lost, the organiser sees which matches and confirms.
4. Two people scoring at once cannot silently overwrite each other.
5. Public pages show changes within a few seconds without reloading.
6. Only signed-in people with the right role can change anything. Every change is in the audit log with the state before and after.
7. `/display` works unattended on a TV.
8. Everything works on a phone. The admin area works on a tablet.

## Rules that are easy to get wrong

- Penalties count only when the score is level, and a knockout match cannot end level.
- 12-5 is not a possible table tennis game. Nor is a game played after the match is decided.
- DNF and DSQ rank below every valid time, whatever the clock says.
- A darts or NFS round cannot be closed while someone has no score and is not marked absent.
- A tie on the cut line follows the competition's rule: everyone tied goes through, or the organiser enters a tie-break.
- A bye is not a win in group statistics, but is a point in a Swiss tournament.
- A competition has a champion only after the organiser has confirmed its results. There is no ranking or champion across competitions.

## Out of scope

Public accounts, betting, chat, a chess engine, video, and importing the legacy data.
