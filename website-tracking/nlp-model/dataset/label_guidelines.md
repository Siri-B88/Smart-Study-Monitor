
# Website Classification - Labeling Guidelines

## 1. Educational
Content primarily intended to teach or explain a subject.

Examples:
- Programming tutorials
- Mathematics lectures
- Science lessons
- Technical documentation

## 2. Entertainment
Content primarily intended for recreation.

Examples:
- Comedy videos
- Gaming highlights
- Movies
- Celebrity news
- Music performances

## 3. Focus Support
Tools primarily intended to support studying and productivity.

Examples:
- Pomodoro timers
- Study planners
- Task managers
- Productivity dashboards

## 4. Uncertain
Content that does not provide enough information
for a reliable classification.

Examples:
- Empty titles
- Random words
- Extremely ambiguous descriptions

## Labeling rules

1. Label the actual content, not just the domain.
2. Do not infer a category from a website name alone.
3. Use the primary purpose of the content.
4. Do not create contradictory labels for similar examples.
5. Synthetic examples must be reviewed.
6. Preserve source information and licensing details.
7. Keep related examples in the same dataset split.

## Boundary decisions (added during Phase 1 review, 2026-11-29)

These rules record how borderline cases were labeled so future reviews stay consistent.

1. Study tools vs study content: a page that *manages* studying (flashcard
   organizer, spaced-repetition queue, timetable generator, note-taking app)
   is `focus_support`; a page that *teaches* a subject is `educational`.
2. Background focus audio ("lo-fi beats to study", "rain sounds for
   concentration") is `focus_support`, consistent with the original example
   "Focus music and study workspace". Ordinary music videos are `entertainment`.
3. Technical/no-content pages (404, access denied, parked domain, redirect,
   maintenance, directory listing, "Home", "Welcome", "Untitled", "New Tab",
   sign-in walls) are `uncertain`.
4. Research papers and course catalogue entries for a specific subject are
   `educational`.
5. Motivational/self-help pages with no study tool are not `focus_support`;
   such records were rejected rather than forced into a label.
6. Related examples about the same concept (e.g. two Pomodoro timer pages,
   two "untitled" pages) share a `group_id` even when they come from different
   files or sources.
