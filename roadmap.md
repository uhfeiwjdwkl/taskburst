# Roadmap
- [ ] Today pill: every item opens details
- [ ] Home widget borders and reserved empty spaces
- [ ] Schedule split screen, editable partial sessions, Unschedule in editors, desktop date/time typing
- [ ] All bulk toolbars always offer select/deselect all
- [ ] Typed task/archive/upcoming-event bulk attribute editing
- [ ] Multi-field staged timetable editing; extra calendar fields; exit selection on save
- [ ] Inclusive shared day-plan/planner collection; item selection, timetable/recurring switches, single-copy print with duration/end times
- [ ] Time calculator on scheduling screens
- [ ] Correct schedule day overflow counts
- [ ] Results: blank one-part defaults, zero scores, subparts, notes by subject, flags, assessment periods and reliable editing
- [ ] Date fields: editable current-year seed without saving incomplete dates
- [ ] Calendar Full view: clickable non-recurring items and multi-day spans
- [ ] Centre current-time line when entering homepage and Calendar timelines
- [x] Event menu deletion: accessible confirmation and immediate recently-deleted storage; default calendar scale fits two lines in 15 minutes
- [x] Calendar refinement: tight two-line scale, size setting, homepage Add Event, compact side-by-side month calendar
- [ ] Current request: reliable details deletion for events/tasks/list items/subtasks
- [ ] Current request: full-width boxed month days with non-recurring activity counts
- [ ] Current request: high-contrast mobile due pills
- [ ] Current request: live event updates, unified timing, proportional five-minute-minimum timelines
- [ ] Calendar fullscreen and editable home widget layout (size, add/remove, reorder)
- [ ] Unified partial scheduling for whole tasks/subtasks; preserve partial items in bank
- [ ] Duplicate tasks clear schedules and completion; undated subtasks clear time
- [ ] Linked progress-box/subtask ordering controls
- [x] Guide update skipped as requested
- [ ] List items on day calendar (click → details, complete/delete sync)
- [ ] Stop sync on Categories / Lists / Calendar page clicks
- [ ] Improve list item syncing
- [ ] Tasks deletion-safety parity with archived tasks
- [ ] Travel time shown in event details, calendars, "now" card
- [ ] Manual reorder sets sort box to "Manual order"
- [ ] Time-remaining pill after due date, colour bands configurable in settings
- [ ] Save button at top of settings popup beside X
- [ ] Subtask reorder reorders progress boxes
- [ ] Better popups for partial/list-item sessions
- [ ] Fix Supabase auth lock contention
- [ ] Travel time: dotted, faded, no emoji, in time views
- [ ] Default task time 0m (setting); stopwatch bar only after first timer use, show spent mins

- [ ] Web push: dispatcher connected; real iOS/Windows receipt requires enabled physical devices
- [x] Device notification controls, opt-in suggestion, multi-time reminder editor and Home/Calendar entry points
- [x] Global and per-item multiple/custom alert times (default at start)
- [x] Description indicators on task/subtask cards and calendar event/session cards

## December 22 request
- [ ] Linked reminders from every item and immediate device queue updates
- [ ] VAPID dispatcher and five-minute scheduling connected; physical-device delivery unverified
- [ ] Description indicators across item cards
- [ ] Adjustable day-plan/planner page margins and event sizes
- [ ] Remembered timer/stopwatch wake toggle and temporary Calendar-only wake toggle
- [ ] Preview, export and rule tests

## Current reminder update
- [x] All-device reminder queues, persisted notification inbox and unread state
- [x] Bell popup on Home/Calendar, inline Home alerts and editable linked reminders with urgency
- [x] Notification item navigation, reminder-only defaults and New Reminder button
- [x] Delivery-rule tests and mocked preview checks; notification functions deployed
- [ ] Real iOS/Windows push receipt: requires enabled physical devices and a scheduled reminder

## Item-linked timer sessions
- [x] Exact calendar and item-details play targets; timer/stopwatch identities in History
- [ ] Audit remaining play actions outside calendar and item details
- [x] Cumulative task/subtask/list card and item-details time; clickable task breakdowns
- [ ] Keep time totals consistent on save, discard, deletion and restore; avoid per-second sync
- [x] Four timer-session rule tests
- [ ] Real timer save/restore and remaining card preview checks

## Page consistency and offline sync
- [ ] Consistent main page headings, Home links, spacing, actions and wrapping tabs
- [ ] Measured top-navigation sizing with visible mobile controls
- [ ] Three-way item merging for offline collections and retained stale queues
- [ ] Regression tests and desktop/mobile preview checks
- [ ] Explain analytics warning and safe recovery for already lost events
