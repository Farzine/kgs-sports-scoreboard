# Scoring rules

What the software counts and how it decides. Organisers can change most numbers under Competitions, Settings. The format, the points for a win and the tie-breaks lock when the draw is made. The scoring settings of the sport lock when the first match starts.

## Every competition

- A result counts only when it is **final**. Live scores never change a table or a bracket.
- Players move on by themselves. The software works out every place again from the final results after each change.
- A **walkover** gives the win without a score. It adds nothing to goals, games or legs.
- A **bye** sends a player to the next round without a match.
- **Correcting** a final result updates everything after it. If the change puts someone else into a match that already has a score, that score has to be cleared. You see the list first and confirm it. If the same player still wins, later matches stay as they are.
- A competition counts for the championship only after **Confirm results**. A later correction takes the confirmation back.

### Formats

| Format              | How it works                                                                                                                                                                                                               |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Groups and knockout | Everyone in a group meets once, or twice if you choose that. The best places go to the knockout. Group mates are kept apart there for as long as possible. With two from each group, they can only meet again in the final |
| Knockout            | Losers are out. Without 4, 8, 16 or 32 entries, the best seeds get a bye                                                                                                                                                   |
| Round robin         | Everyone meets everyone. The table decides                                                                                                                                                                                 |
| Swiss               | A fixed number of rounds. Players meet others with a similar score and never the same person twice                                                                                                                         |
| Ranked rounds       | Everyone is ranked on their own result. The best go to the next round until the final. Used for time trials, heats and elimination                                                                                         |

### Level on points

Tables are sorted by points and then by the tie-breaks of the competition, in the order you set. The result between the players only looks at matches among those who are still level. If it separates some of them, the rest are compared again among themselves.

If everyone is still level and the place matters, the software does not guess. The tie appears on the Results page. Play a decider or draw lots, then put the players in order. Nobody moves on from that group until this is done. If you made a mistake, change the order under "Settled ties". A decision counts only for exactly those players. If a correction changes who is level, you are asked again.

A place matters when it is one of those that go through, because the bracket depends on the order, or when it is one of the first three places in a round robin, a Swiss table or a final round.

## FIFA

- A win gives 3 points, a draw 1 and a loss 0.
- Tie-breaks: goal difference, goals scored, result between them, wins.
- A knockout match needs a winner. If it is level after normal time, you enter extra time (when it is switched on) and then penalties (when they are switched on).
- Goals in extra time count as goals. Penalties do not.
- Extra time or penalties can only be entered while the score before them is level. A shootout cannot end level.
- With both switched off, a level knockout match cannot be made final. Play on, or give a walkover.

## Chess

- A win gives 1 point, a draw 0.5 and a loss 0. In a Swiss tournament a bye gives 1 point.
- Tie-breaks can use Buchholz (the points of all your opponents added up), Sonneborn-Berger (the points of opponents you beat, plus half the points of those you drew with), wins and the result between them.
- Swiss pairing starts the next round when the last game of a round is final. It pairs players on the same score, avoids repeated pairs, evens out white and black, and gives an odd player at most one bye.
- With few players, too many rounds would force a repeated pair. The draw then asks for fewer rounds.
- An abandoned game, when allowed, counts as played and gives nobody points.
- A drawn or abandoned knockout game needs the winner of a tie-break game.
- The colours can be swapped before the result is entered. Moves (PGN) and a link to the game are optional.

## Need for Speed

- Times are entered as `1:42.310`, `42.31` or `42` and stored in whole milliseconds.
- The **official time** is the race time plus penalty seconds.
- A driver who did not finish, did not start or was disqualified has no time. They rank behind everyone with a time: did not finish, then did not start, then disqualified. For a disqualified driver the recorded time does not count.
- Equal times are split by the best lap. If that is equal too, the drivers share the place, and you settle it when it is one of the first three. A lap from a disqualified run does not count.
- With several runs, either the fastest run counts or all runs are added up. When runs are added up, a driver with a missing run ranks behind everyone who completed them all.
- **Ranked by points:** each heat gives points for the position, 10, 8, 6, 5, 4, 3, 2, 1 unless you change it. Equal times share the position and its points. Level totals are split by the fastest time.
- **Head to head:** the lower official time wins. The best lap splits equal times. If both are equal, or neither driver finishes, the race is run again.

## Darts

### Ranked rounds

- Each player gets a number of turns of three darts. The highest total wins. Any total can be entered, so custom targets work too.
- With countdown scoring, players start at 301 or 501. Whoever finishes ranks first, by the fewest turns. The others rank by what they have left.
- Level totals are split by the best single turn, if that is switched on. A bust is not a turn that counts.
- An absent player ranks last.

### Who goes to the next round

- **A share of the round:** rounded up. 50% of 15 players is 8.
- **A fixed number:** that many go through. When that many or fewer are left, they play the final.
- **Size of the final:** once this many or fewer players are left, that round decides the winner.
- If only one player would go through, or only one has a valid result, there is no other round. This one decides the winner.
- **Level on the last place:** either everyone who is level goes through, or you decide after a decider. When everyone is level, everyone goes through.
- Nobody goes through without a valid result.
- If nobody has a valid result in the last round, there is no winner. Correct the round or play it again.
- A round can only be closed when everyone has a score or is marked absent.

The same rules apply to ranked rounds in Need for Speed.

### Head to head

- 301 or 501, best of 1, 3, 5 or 7 legs. Finishing on a double is optional.
- A turn that goes below zero is a bust and scores nothing. When finishing on a double, leaving 1 is a bust too.
- Totals that three darts cannot give, such as 179, are refused.

## Table tennis

- Best of 1, 3, 5 or 7 games. A game goes to 11 with a lead of two. At 10-10 play goes on until someone leads by two.
- Scores that cannot happen are refused, such as 13-5 or a game after the match is decided.
- In groups, a win gives 2 points and a loss 1.
- Tie-breaks: result between them, game difference, point difference, wins.
- Doubles are entered as pairs and scored in the same way.

## Championship

- Every confirmed competition gives points: champion 10, runner-up 7, third place 5, taking part 1. Whoever gets a medal does not also get the point for taking part. A person who enters a competition more than once gets that point once. A department gets it for every entry.
- Without a match for third place, both losing semi-finalists are third.
- In ranked rounds, someone who was absent or did not start in the first round gets nothing.
- Points go to people or to departments. A pair from one department earns that department its points once.
- Level totals are split by champion titles, then runner-up places, then third places.
