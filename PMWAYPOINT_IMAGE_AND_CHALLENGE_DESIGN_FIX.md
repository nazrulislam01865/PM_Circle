# PMwaypoint — Archive 8 correction

- Both editorial generation paths use the shared saved model and pixel dimensions. The former Insights cover_size JSON setting is ignored on load and retired on next save. Old default image guidance is updated; custom image guidance is preserved, and the actual configured dimensions win during generation.
- The per-feature Insights cover enable switch remains independent. Changing shared dimensions affects future covers in both modules. Existing covers are untouched; display cropping rules are unchanged.
- Daily Challenge detail metadata uses Insights-style muted typography, border lines, icons and separators. Countdown is still live and list-page styling is unchanged. Course pill styling is reused for non-link scenario topics; course topic links retain behavior.
- No migration, package, additional query, or paid request added. Restart queue workers after installing the backend change.

## Verification
30 of 32 selected Node assertions passed with --experimental-strip-types; two pre-existing failures on both archives relate to scenarioShare.share() and old route text. 210 PHP assertions passed across six scripts; article template and some rotation/similarity checks blocked by missing mbstring. Five PHP syntax checks and two TSX transpilation checks passed. Full app tests, typecheck, build, browser and live AI unverified.
