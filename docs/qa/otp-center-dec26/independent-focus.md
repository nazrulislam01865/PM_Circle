# Independent theme-focus verification

An actual Laravel application with the final compiled client assets ran in a disposable local SQLite database. Chromium used synthetic user/admin sessions and blocked all external requests. The browser checked both light and dark appearances, including 390 px guest/auth screens, 1100 px member screens and 1280 px admin screens.

- **26/26 browser observations passed**, zero uncaught browser errors: sign-in email/password/OTP method, OTP-mode email, registration email, mobile guest More control, modal close and its first category, public policy navigation, member account field, Community shared dropdown, admin Create Course by AI title field and positive status tag.
- **2/2 extra standalone launch checks passed**: a keyboard-focused external-link control (the link was not activated) uses a solid lavender outline with 9.02:1 contrast on the dark canvas. The mint brand eyebrow and its dot retain #40DCC0.
- Changed light-mode rings use electric violet #5535D4 (6.92–7.38:1 for tested surfaces), and dark public/member rings use light violet #C4B8FF (8.81–9.86:1). Course AI's white prototype body retains a violet ring in both overall application appearances, 7.38:1.
- Existing member account fields intentionally keep their established border/glow geometry. Their source stylesheet is byte-identical to the previous verified release. Settled keyboard focus borders are violet in light mode, light violet in dark mode, with contrast 7.38:1 and 8.81:1 respectively. The separately styled admin shell stays on its existing theme.
- The green Course AI positive status tag remained exactly rgb(17, 103, 89) on rgb(216, 248, 239) in both appearances. No decorative mint or semantic success color was globally replaced.

These are representative screen and interaction checks, not a claim that each individual element on every route was manually inspected. No changes were deployed; no real member data or credentials were used.

Machine-readable measurements: independent-focus-browser.json and independent-launch-focus-browser.json.
