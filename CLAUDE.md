# Live Tab Translator: project rules

Chrome/Edge MV3 extension (WXT + React + TypeScript + Vitest). Product docs live in `doc/` (PRD, PLANNING, RESEARCH).

## Folder structure

```
src/
  entrypoints/   WXT entrypoints (background, offscreen, popup, options, overlay.content). Thin: wire features together.
  features/      One folder per feature (audio, translation, overlay, popup, options).
  shared/        Code used by more than one feature: settings, session, messaging, languages, page-context, lib/.
public/          Static files copied as-is (e.g. the AudioWorklet).
```

## Import rules (enforced)

1. **A feature must not import from another feature.** `features/a/**` may import only from itself and from `shared/**`.
2. **`shared/` must not import from `features/`.** It depends only on itself and libraries.
3. **If two features need the same code, move it to `shared/`.** Don't import it across features.
4. **Only `entrypoints/` may import from several features.** When a feature needs another feature's capability, the entrypoint passes it in (e.g. the options entrypoint passes `testApiKey` from `translation` into `OptionsApp` as a prop).

Quick check (should print nothing):

```sh
grep -rnE "from '@/features/" src/shared
for f in src/features/*/; do n=$(basename "$f"); grep -rnE "from '@/features/" "$f" | grep -v "@/features/$n/"; done
```

## Conventions

- Tests sit next to the code as `*.test.ts(x)`. Run `npm test` and `npm run type-check` before calling work done.
- Use the `#imports` virtual module for WXT APIs (`browser`, `storage`, `defineContentScript`, …).
- The API key lives in `local:` storage only. Settings and layout live in `sync:` storage. Commit sync writes at the end of a gesture, never per pointer move (sync write quota).
