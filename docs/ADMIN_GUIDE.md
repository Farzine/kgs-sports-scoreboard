# Admin guide

For the people who run the championship. Sign in at `/admin`.

## Who can do what

| Role        | Can do                                                                                                                        |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Super admin | Everything, including creating events and accounts                                                                            |
| Event admin | Everything inside the events assigned to them: people, competitions, schedule, corrections, results                           |
| Scorekeeper | Enter scores and make results final, in all competitions of their events or only in chosen ones. Cannot change a final result |
| Viewer      | Look at the admin area without changing anything. Email addresses are hidden                                                  |

Accounts are made under **Settings, Accounts**. There is no public registration.

## Before the event

1. **Events.** Create the event. Set the date, the timezone and the sports. A new event is a draft.
2. **Participants.** Add people one by one or import a CSV file. The first line names the columns: `name` is required, `department`, `designation`, `email` and `status` are optional.

   ```csv
   name,department,designation,email,status
   Example Person,Design,UI/UX Designer,person@example.com,confirmed
   ```

   The status is registered, confirmed or withdrawn. Empty means registered. People who are already registered are skipped, and you see why. The import window shows this format too and has an example to download.

   If the file looks different, choose **Correct with AI**. An AI model finds the columns and repairs names, departments, designations, email addresses and registrations. You then see every person with the line from your file, the changed ones first, and the lines that were left out. Nothing is saved until you choose **Add**. The AI can be wrong, so compare them, and check that departments and designations are not mixed up. It takes up to 200 lines at a time.

   For this the file, with its names and email addresses, is sent to OpenRouter. The app asks OpenRouter to use only providers that do not collect the data. Choose **Import as it is** if the list must not leave the company. The button needs an OpenRouter key on the server, see [Deployment](DEPLOYMENT.md).

3. **Competitions.** Create one for every tournament. Choose the sport, the format and the scoring. [Scoring rules](SPORTS_SCORING_RULES.md) explains each setting.
4. Add the entries. In a competition for teams, give the team a name and choose its players there. The same person can play for another team in another competition. Put the entries in order of strength if you want a seeded draw, then **make the draw**. You can still add and remove players after that, see below.
   With **groups and knockout** you see the groups before the draw. The first players you add decide how many there are. After that, everyone stays where they are: newcomers join the smallest group, plus adds an empty one, and the bin beside the name of a group deletes it. Drag a player by the dots to another place or group, by mouse or by touch. With a keyboard, use the arrow keys on the dots, or choose the group from the list. Then **Draw with these groups**, or let **Draw at random** make new ones. You can still change the groups after the draw, until the first score is entered. When a group gets bigger or smaller, all matches of the competition are planned again.

   A **Need for Speed** competition starts with six groups of up to four. **Add players** below a group opens the list of participants. Whoever is in a group already is not in the list. If a group is full, a player you move there swaps places with the one you drop them on. The best two of each group go on: four groups of three, two groups of four, then the final of four. The settings change the size of the groups, how many go through and the groups of each round. The app fills the later rounds when all groups of a round are closed. You can change those groups too, on the page of the competition, until somebody in that round has a result.

   **Every sport can be drawn by hand.** What you choose depends on the format:

   | Format                  | By hand                                                                                                                                                   |
   | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | Knockout, Swiss         | **Draw by hand** lets you choose who meets in round 1. An empty place is a bye. **Fill the rest** places everyone you have not chosen                     |
   | Groups and knockout     | **Add players** below a group, or drag players between groups. The number of groups then stays as it is. Pairs and teams are added first and then dragged |
   | Ranked rounds in groups | **Add players** below a group. Need for Speed starts this way. For darts, choose **The best of each group** in the settings                               |
   | Round robin             | Nothing to choose, because everyone meets everyone                                                                                                        |

   The later matches still follow from the results.

   For table tennis, FIFA and chess, the setting **Knockout type** offers a double elimination. A player is then out after two losses. The second match of its final appears only when it is needed. The setting locks with the draw.

5. **The schedule is made with the draw.** Every match gets a time and a place from the settings of the competition: its start (without one, 10:00 AM on the day of the event), the minutes per match, and the places. Write several places with commas, such as `Table 1, Table 2`, and that many matches run side by side. Nobody is planned twice at the same time, and no table either, also not in another competition of the event. Later matches, such as the next Swiss round, get their time when they appear.

   Change single matches on the **Schedule** page. **Plan times again** makes new times for a whole competition. So does a new start, length or place in its settings, until play starts. Both replace times you set by hand. For matches of which the players are not known yet, nobody can look ahead, so check the overlaps when the groups are done. Times are entered and shown with AM and PM. Overlaps are shown at the top: someone who plays twice at the same time, or a table that is used twice.

6. **Publish** each competition. Until then the public cannot see it.
7. On the Events page, set the status to upcoming and choose **Show on public site**.
8. **Settings, TV display** decides what the television shows, in which order and for how long. Open `/display` on the television and press the full-screen button. It fits any screen, also one that stands upright. On a phone it scrolls. Every screen shows one sport. To keep a television on one sport, click that sport at the bottom, or open for example `/display?sport=chess`.

## During the event

Set the event to **Live** and open the **Score desk**.

1. Find the match by name, round or table.
2. Enter the score. It is saved at once and the public sees it about a second later. The first score starts the match.
3. Press **Finalize**. Only now does it count. Winners move to their next match by themselves.

| Sport          | How to enter it                                                                                     |
| -------------- | --------------------------------------------------------------------------------------------------- |
| FIFA           | Plus and minus for goals. Extra time and penalties appear when the score is level in a knockout     |
| Chess          | Check the colours, then choose the result                                                           |
| Need for Speed | Type the time, such as `1:42.310`. Choose the outcome for someone who did not finish                |
| Darts          | In rounds, type each turn. Head to head, press a common score or type one. The software counts down |
| Table tennis   | Tap a side for each point. The next game starts by itself. You can also type the finished games     |

"Saved" means the server has it. If the network drops, the score stays on the screen and is sent when the connection is back. Do not close the page while it says "Not saved yet".

If two people score the same match, the second one is told that the score changed and can show the latest one.

**Someone does not show up:** More options, Walkover.

## Fixing mistakes

| Problem                                      | What to do                                                                                                                              |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Wrong score, still live                      | Change it                                                                                                                               |
| Wrong final result                           | Open the match, **Correct the result**                                                                                                  |
| Made final too early                         | **Reopen**. The score stays                                                                                                             |
| The match has to start again                 | **Reset**. The score is cleared                                                                                                         |
| Reset or corrected by accident               | **History of this match**, then **Undo**                                                                                                |
| Two players in the wrong place               | Competitions, the competition, **Change who meets in the knockout**. Until the first knockout match starts, also for places from groups |
| A wrong player, time or place in the bracket | Competitions, the competition, choose the match in the **bracket**. See below                                                           |
| A misspelt name                              | Participants, the person, change the name. It changes everywhere                                                                        |
| Someone in the wrong group                   | Competitions, the competition, **Groups**. Only before the first score                                                                  |
| A tie put in the wrong order                 | Results, **Settled ties**, change the order                                                                                             |
| Wrong draw                                   | Competition settings, **Clear the draw**. You type the name of the competition to confirm                                               |

### Players and groups after the draw

The page of the competition has **Add players** and a bin beside every name, in every sport and format, also during play. Newcomers get their matches and times at once, and later matches that are still open move back behind them. Everyone else keeps their group, their opponents and their scores. If a score would be lost, you are asked first.

- **Groups**: choose the group, or take the smallest. **+** adds a group and the bin beside its name deletes one, until the first score is entered. The players of a deleted group move to the others.
- **Knockout**: a newcomer takes a free place. Before the first score, a full bracket grows. After it, only free places are left. Whoever has played stays: give a walkover instead of removing them.
- **Swiss**: a newcomer meets the player without a game, or starts in the next round.
- **Need for Speed and darts**: a newcomer joins round 1. If round 2 has begun, its results are cleared, after a question.

### Editing the bracket

Every match of the bracket on the page of the competition has **Edit**. It changes the players, the time and the place, before and after the match.

- **By the results** is the normal choice: the player comes from the draw, the groups or an earlier match. Choose a name to put someone else there. A hand beside the name shows which places were set by hand.
- Someone who already plays in this round swaps places. Someone who still has a match in another round cannot be chosen: change that match first. Only players of this competition can be chosen.
- With **Keep the score**, the score stays and belongs to the player you chose. Without it, the match is played again.
- Later matches follow by themselves. If scores there would be lost, you are asked first.
- When a corrected result gives the same player, the place follows the results again.

A correction that changes who plays in a later match clears the score of that match. You see which ones before you confirm.

The **Audit log** records who changed what, with the values before and after.

## After the last match

1. **Results** shows what is left. Settle any tie there.
2. Press **Confirm results** for each competition. The champion then appears on the Champions page and on the home page.
3. Set the event to **Completed**. It stays on the public site until you show another one.
