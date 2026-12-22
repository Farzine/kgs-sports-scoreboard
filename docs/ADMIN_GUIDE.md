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
2. **Participants.** Add people one by one or import a CSV file. The first line names the columns: `name` is required, `department`, `email`, `team` and `status` are optional.

   ```csv
   name,department,email,team
   Example Person,Design,person@example.com,Red kites
   ```

   People who are already registered are skipped, and you see why.

3. **Competitions.** Create one for every tournament. Choose the sport, the format and the scoring. [Scoring rules](SPORTS_SCORING_RULES.md) explains each setting.
4. Add the entries, put them in order of strength if you want a seeded draw, then **make the draw**. Entries are fixed after that.
5. **Schedule, Fill in times** gives every match a time and a place. Times are entered and shown with AM and PM. List all tables or consoles and matches run side by side. Overlaps are shown at the top: someone who plays twice at the same time, or a table that is used twice.
6. **Publish** each competition. Until then the public cannot see it.
7. On the Events page, set the status to upcoming and choose **Show on public site**.
8. **Settings, TV display** decides what the television shows, in which order and for how long. Open `/display` on the television and press the full-screen button. Every screen shows one sport. To keep a television on one sport, click that sport at the bottom, or open for example `/display?sport=chess`.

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

| Problem                        | What to do                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------------ |
| Wrong score, still live        | Change it                                                                                  |
| Wrong final result             | Open the match, **Correct the result**                                                     |
| Made final too early           | **Reopen**. The score stays                                                                |
| The match has to start again   | **Reset**. The score is cleared                                                            |
| Reset or corrected by accident | **History of this match**, then **Undo**                                                   |
| Two players in the wrong place | Competitions, the competition, **Swap players**. Only before the first match of a knockout |
| A tie put in the wrong order   | Results, **Settled ties**, change the order                                                |
| Wrong draw                     | Competition settings, **Clear the draw**. You type the name of the competition to confirm  |

A correction that changes who plays in a later match clears the score of that match. You see which ones before you confirm.

The **Audit log** records who changed what, with the values before and after.

## After the last match

1. **Results** shows what is left. Settle any tie there.
2. Press **Confirm results** for each competition. The champion then appears on the Champions page and on the home page.
3. Set the event to **Completed**. It stays on the public site until you show another one.
