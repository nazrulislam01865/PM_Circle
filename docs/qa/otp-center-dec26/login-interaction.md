# Centered OTP login and violet keyboard focus

Actual compiled client and local Laravel server. The published digest, measured geometry, and exact focus color observations are included in the JSON files. No credentials, remote auth service, OTP transmission, real account, or external payment/provider call used.

Two environments: Google option configured with inert test values and Google-disabled fallback. Light/dark themes; 320×650, 390×844, 820×900, 1440×900 and 1920×1080 for configured Google, and 320×650, 390×844 and 1440×900 for disabled Google. All scenarios verified password→OTP→password, pointer and keyboard activation, violet visible keyboard rings for both switches, email, password, Google (when configured), and the forgot-password link.

The card compacted and centered in the same rail. On desktop the two column midpoints align. Header, introductory copy/artwork, footer and page scroll remained stable; no horizontal overflow. The intentionally shown password was cleared and re-masked, email and Remember me retained, hidden password skipped by keyboard navigation. The revealed-text password state had a small 2px layout difference compared with the re-masked state, while masked-password and OTP surrounding layout matched within a fraction of a CSS pixel. Exact maxima are in summary.json.

All browser POST/PUT requests and external destinations were blocked; no mutation was attempted. The read-only SQLite check confirmed zero users, jobs and payment orders. No uncaught browser exceptions.
