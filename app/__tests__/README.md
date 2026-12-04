# Application tests

Jest tests are grouped by the feature or behaviour they protect. A group can
contain service, component, and screen tests; choose the group by responsibility
rather than by the location of the implementation.

| Folder | Coverage |
| --- | --- |
| `backup/` | Export/import, encryption, Drive backup, recovery, password prompts |
| `profiles/` | Child profile editing/deletion, expected children, active child selection |
| `onboarding/` | Initial country selection, startup country data, importing during setup |
| `content/` | Articles, activities, search, bookmarks, daily reads, video, offline content |
| `growth-and-health/` | Growth charts, measurements, health schedules, milestones, dates and ages |
| `notifications/` | Notification generation, scheduling, reminders, permission handling |
| `navigation/` | Back behaviour, return routes, deep/external links, screen lifecycle |
| `localization/` | Language selection, translated strings, string updates, localised digits |
| `shared-ui/` | Shared controls, layout, accessibility, rendering, test ID coverage |
| `data-and-sync/` | Content sync, connectivity, persistence, migrations, diagnostics, taxonomy |
| `integrations/` | Firebase bridges, authentication, analytics, event delivery, advertising consent |

Run the full application suite:

```sh
npm test -- --runInBand
```

Run one group or one file:

```sh
npm test -- --runInBand app/__tests__/backup
npm test -- --runInBand app/__tests__/shared-ui/testIdCoverage.test.ts
```

Keep test files focused on a behaviour or component. Extend the matching file
when adding closely related checks; create a new file in the appropriate group
for a separate responsibility. Regression tests belong with the affected
feature, even when they reproduce a bug spanning several implementation files.
Do not duplicate a test across groups.

The existing Jest discovery pattern includes all these folders. Tests in
`scripts/__tests__/` check repository/build tooling and remain separate; run
those JavaScript checks with `npm run test:tooling`.

The old root `__tests__/App.test.tsx` was an unused starter template outside Jest's
configured discovery paths. It rendered the native app without assertions and
was removed during this reorganisation. The application tests above retain the
behavioural checks that were already running.
