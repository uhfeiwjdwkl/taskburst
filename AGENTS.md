# Architecture rules
- Centralize event duration, timing labels, and timeline scale in eventTiming so all event presentations use consistent timing.
- Use shared resultParts derivation and ResultPartFields for result breakdowns so nested scores, zero values and notes remain consistent across tasks and assessments.
- Handle partial date entry in the shared Input without committing incomplete dates, so date forms can seed the current year safely.
- Use native PushManager with a dedicated messaging-only worker for Web Push; never cache the app shell or use Firebase for this module. Keep device preference keys out of account sync.
- Coordinate Screen Wake Lock requests through useScreenAwake so independent timer/calendar cards never release each other's locks.

- Derive item time breakdowns from saved focus sessions through timerSessions; keep exact item and underlying session links, and commit task time only on session save to avoid per-second account sync.
