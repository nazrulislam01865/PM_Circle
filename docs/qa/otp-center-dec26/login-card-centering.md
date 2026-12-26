# Login mode alignment

The previous rail kept all of the omitted password field's height below the OTP card. That preserved the footer but placed the OTP card noticeably above the centre of the left hand introduction.

The login-only rail now reserves exactly the same omitted height, split evenly before and after the card using the existing field height, label/line-height and form-spacing metrics. The password layout and login card width are unchanged. No changes to password validation, remember-me state, OTP authorization, Google, password recovery, registration, or server/database logic are needed.

The regression now verifies the midpoints of the password and OTP cards, and the desktop introduction, rather than requiring the old equal card-top position. Header, intro, main, surrounding rail, document and footer geometry must stay stable when toggling. The OTP card must genuinely become shorter, expose the original send-code control and preserve the email/remember-me state while clearing the password. The password field returns when switched back. Signup and password recovery must not acquire a login-only rail.

## Automated evidence

- Focused Laravel authentication and registration regression: 41 tests, 613 assertions passed. See `login-auth-phpunit.json`. The broader authentication suite is recorded separately.
- Focused React/source contracts: 23 checks passed, including centered rail styling, independent login methods and Google/signup behavior. See `login-static-regression.log`.


## Compiled browser results

Independent Chromium tests on the final client manifest `4a05d9ba3d132d565cab0bba025a0d7de14e42a5467e1abeffab25e8b5f82085` passed all 22 scenarios: nine viewport sizes each with Google enabled and disabled (320×650, 375×812, 520×844, 800×840, 820×900, 1024×768, 1440×900, 1440×560, 1920×1080), plus separate signup and forgot-password routes in both configurations. The card is about 87.39 CSS px shorter in OTP mode, with 43.7px reserved on each side. The measured card midpoint differs by at most 0.02px; desktop card and introduction midpoint agree within 0.02px. The surrounding layout rectangles remain stable to within 0.02px due to subpixel rounding. Document dimensions and scroll position did not change, and no horizontal overflow or uncaught page error was detected. Each state switched back correctly. Both modes preserved the presence/absence of the configured Google button and existing recovery link.

Evidence: `login-layout-google-results.json`, `login-layout-plain-results.json`, and the four paired synthetic-fixture screenshots. Browser tests never submitted login, OTP or Google requests; server authentication was verified separately with fake mail/provider responses.

The optional `login-mode-geometry.cjs` updates the old top-position assertion to symmetric padding and midpoint checks across the same responsive matrix. To reproduce, use a local isolated Laravel app (after migration and build), with installed Playwright Core and a Chromium executable. From the project root, set `QA_LOGIN_URL` to the local origin, `CHROMIUM_EXECUTABLE` to the browser path, and `PLAYWRIGHT_MODULE` if the test's dependency is installed outside this project. Run `node docs/qa/otp-center-dec26/login-mode-geometry.cjs` for the disabled-Google state or append `--google` when test-only Google configuration is enabled. No real credential values are required.
