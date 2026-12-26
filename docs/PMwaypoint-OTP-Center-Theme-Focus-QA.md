# PMwaypoint — sign-in centering and theme focus

This full release is based on the prior Plan Lifecycle archive (`9f3c4d59…`). Changes are presentation-only; no authentication policy, account state, API, AI, plan, billing, or database code is modified.

## OTP alignment

Login removes its password row when OTP is selected. The previous OTP-only rail reserved that amount below the card, leaving the visible card above the introduction's midpoint. The same measured field/form reservation is now split into equal block-start and block-end spacing. The surrounding page rail retains the same footprint. The password state, actual OTP submission/verification, remember-me behavior, Google provider gate, artwork, header/footer, registration and recovery retain their existing logic. There is no new database migration.

## Theme focus

The former mint-green focus ring used by Growth UI, guest menu, policy navigation and the dark theme now uses a shared `--pmw-focus` role. Violet is used on light surfaces and the existing lighter lavender on dark surfaces. The standalone launch page and the Course AI authoring body (its own existing violet prototype) use matching focus colors. Existing focus widths, offsets and keyboard cues remain. Existing admin/legacy blue focus, other violet focus interactions, genuine success states, mint artwork, charts, button fills and accent colors are not changed. No blanket color replacement or focus removal was performed.

## Verification

- Independent compiled centering: 22/22 scenarios (nine viewport widths from 320 to 1920 with Google enabled and disabled, plus signup/recovery isolation). OTP card shortens by about 87.4 CSS px and the center remains within 0.02px. Header, intro, rail/footer and document/scroll remain stable. Paired synthetic screenshots included; source screenshot with personal input was not included.
- Separate 16-scenario independent interaction run: 155/155 observations. Revealed-password reset caused only 1.008px maximum card-midpoint change, 2px document rounding, zero scroll shift; masked-state geometry stable to 0.016px. Both themes, Google on/off, keyboard focus and cleared password passed.
- Focus theme: 12/12 focused static and color-contrast checks; light violet on white 7.38:1, dark lavender on workspace 9.86:1, and standalone launch lavender on deep ink 9.02:1. Independent actual compiled browser focus audit: 28/28 observations (including standalone launch), no page errors; changed outlines contrast 6.92–9.86:1. Login, signup, mobile guest menu, policy nav, member account/community and Course AI checked. Genuine mint brand and positive states preserved.
- Authentication: 55/55 Laravel tests, 726 assertions; includes password, OTP, Google, signup, recovery and account enforcement using isolated data and fake providers. No real OTP or mail was sent.
- Full PHP regression: 1,124/1,176 passed, 24,727 assertions; exactly the same 42 inherited failures, 4 inherited errors and 6 skips as prior release, zero new failing identities.
- Full JS regression: 1,127/1,560 passed, 433 inherited failures identical by name to the previous release (1,123/1,556). Four added assertions pass, no missing test names.
- TypeScript, client + phase4 guest CSS, SSR build all passed. Client manifest SHA-256 `4a05d9ba3d132d565cab0bba025a0d7de14e42a5467e1abeffab25e8b5f82085`; SSR manifest `ab47be2cd116be45b299760e05634bc911f2d56e84b9d9db046656d1a253d6c0`.

- Extracted ZIP startup: 11 public pages HTTP 200 including login and signup, guest admin route redirected, three matched compiled assets HTTP 200, prior migrations retained.

The full verified project preserves both plan-lifecycle migrations from the previous release and the earlier guest-support migration. If your database has not yet received them, take a backup and follow the existing migration/deployment runbook. This OTP/focus update introduces none. Rebuild/deploy the matched client and SSR bundles together if using your GitHub/VPS workflow. No production changes were made.
