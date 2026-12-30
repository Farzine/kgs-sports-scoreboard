# Scoring rules

What the software counts and how it decides. Organisers can change most numbers under Competitions, Settings. The format, the points for a win and the tie-breaks lock when the draw is made. The scoring settings of the sport lock when the first match starts.

## Every competition

- A result counts only when it is **final**. Live scores never change a table or a bracket.
- Players move on by themselves. The software works out every place again from the final results after each change.
- A **walkover** gives the win without a score. It adds nothing to goals, games or legs.
- A **bye** sends a player to the next round without a match.
- **Correcting** a final result updates everything after it. If the change puts someone else into a match that already has a score, that score has to be cleared. You see the list first and confirm it. If the same player still wins, later matches stay as they are.
- A competition has a champion only after **Confirm results**. A later correction takes the confirmation back.

### Formats

| Format              | How it works                                                                                                                                                                                                                                       |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Groups and knockout | Everyone in a group meets once, or twice if you choose that. The best places go to the knockout. Group mates are kept apart there for as long as possible. With two from each group, they can only meet again in the final of a single elimination |
| Knockout            | Single or double elimination. Without 4, 8, 16 or 32 entries, the best seeds get a bye                                                                                                                                                             |
| Round robin         | Everyone meets everyone. The table decides                                                                                                                                                                                                         |
| Swiss               | A fixed number of rounds. Players meet others with a similar score and never the same person twice                                                                                                                                                 |
| Ranked rounds       | Everyone is ranked on their own result. The best go to the next round until the final. Used for time trials, heats and elimination                                                                                                                 |

### Groups

- Players are spread over the groups by their order, so that every group is about as strong and as big as the others. The number of groups follows the number of entries: 2, 4, 8 or 16 groups with at least three in each and one more than go through. So the knockout has no byes. With fewer entries there is one group. Once there are two groups or more, nobody is moved any more: newcomers join the smallest group or the one you choose, a new group starts empty, and the players of a deleted group go to the smallest others. **Draw at random** spreads everyone again.
- An organiser can put anyone in another group. Groups may differ in size. Each needs at least two entries, and at least as many as go through.
- Number and members can change until the first score is entered.

### Single and double elimination

- **Single:** one loss and a player is out. There can be a match for third place.
- **Double** is offered for table tennis, FIFA and chess and needs at least three entries in the knockout. Everyone starts in the **upper bracket**, also after groups. A first loss moves a player to the **lower bracket**, a second one puts them out.
- In the **final**, the winner of the upper bracket meets the winner of the lower one. If the upper player wins, they are champion and there is no second match. If the lower player wins, both have lost once and **match 2** decides.
- The loser of the lower final is third. There is no other match for third place. Players who go out in the same lower round share a place.
- A bye exists only in the first upper round. In the lower bracket, a player without an opponent goes straight to the next match.
- A walkover counts as a loss. Someone who has gone home needs one in the lower bracket too.
- Players who have met can meet again in the lower bracket and in the final. The bracket puts this off where it can. Group mates can meet again there too.
- An organiser can put another player into a bracket match. That choice counts instead of the results, until the results name the same player or bring the chosen player into another match of that round. Then the results count again. Winners and losers still move on by themselves.
- **Entries can change after the draw.** Matches that are not concerned stay with their scores and times. In a group, a newcomer meets everyone, and the matches of someone who is removed no longer count. In a knockout, a newcomer takes the bye of the weakest player. A full bracket doubles before the first score: everyone gets a bye and then meets the same opponent as before.
- **Chess with 6 groups, 2 through and double elimination** has a fixed bracket. Round 1 is 2B v 2C, 1E v 2F, 2A v 2D and 1F v 2E. Their winners meet 1A, 1C, 1B and 1D, in this order. Here 1C and 2C, or 1D and 2D, can meet again one round before the upper final.
- **Chess with double elimination** numbers its matches in the order of play, for any number of groups. The bracket runs from left to right with "Round 1", "Losers Round 1" and so on, and open places say "Loser of 8" or "1st in Group A". A bye is not shown and has no number. The schedule follows the numbers.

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

- **The best of each group:** see below.
- **A share of the round:** rounded up. 50% of 15 players is 8.
- **A fixed number:** that many go through. When that many or fewer are left, they play the final.
- **Size of the final:** once this many or fewer players are left, that round decides the winner.
- If only one player would go through, or only one has a valid result, there is no other round. This one decides the winner.
- **Level on the last place:** either everyone who is level goes through, or you decide after a decider. When everyone is level, everyone goes through.
- Nobody goes through without a valid result.
- If nobody has a valid result in the last round, there is no winner. Correct the round or play it again.
- A round can only be closed when everyone has a score or is marked absent.

The same rules apply to ranked rounds in Need for Speed.

### Groups and a final

This is how a new Need for Speed competition starts. Darts can use it too, with the setting **The best of each group**. The numbers can be changed in its settings until the draw:

| Round | Groups | In each group | Go through |
| ----- | ------ | ------------- | ---------- |
| 1     | 6      | up to 4       | 12         |
| 2     | 4      | 3             | 8          |
| 3     | 2      | 4             | 4          |
| Final | 1      | 4             |            |

- An organiser puts the drivers into the groups of round 1. Each group needs at least two.
- Only the own group counts. The best two of each go through, also when another group was faster.
- The next round begins when every group of the round is closed. Winners are spread over the new groups first, then the runners-up, so that all groups are about equal and two from the same group do not meet again at once.
- An organiser can change the groups of a round until somebody in it has a result.
- When drivers are level on the last place that goes through, an organiser decides. The setting **Level on the last place** can let them all through instead.
- A driver without a valid time never goes through. When so many are out that a round would send everyone on, it gets fewer groups. When fewer than two would go on, the round decides the winner.
- Drivers who go out in the same round share a place when they had the same position in their groups. With 24 drivers, those who came third in round 1 share place 13.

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

## Champions

- Every competition has its own champion. There are no points across competitions and no overall champion.
- The champion is shown after **Confirm results**, together with second and third place.
- Without a match for third place, both losing semi-finalists are third.
