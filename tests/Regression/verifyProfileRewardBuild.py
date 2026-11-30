#!/usr/bin/env python3
"""Fail a deployment if the manifest points to a stale reward stylesheet.

Usage: python3 tests/Regression/verifyProfileRewardBuild.py [build-directory]
No third-party dependencies; works on the Mac and the production server.
"""
import hashlib
import json
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[2]
build = Path(sys.argv[1] if len(sys.argv) > 1 else root / 'public/build').resolve()


def require(condition, message):
    if not condition:
        raise SystemExit(f'FAIL: {message}')


def asset(relative):
    path = (build / relative).resolve()
    require(path.is_relative_to(build) and path.is_file(), f'Missing or invalid asset: {relative}')
    return path


manifest = json.loads((build / 'manifest.json').read_text())
for entry in manifest.values():
    for relative in [entry['file'], *entry.get('css', []), *entry.get('assets', [])]:
        asset(relative)

css_path = asset(manifest['resources/css/app.css']['file'])
css = css_path.read_text()
# Match the actual selector and declaration, not a similarly named metadata rule.
rules = re.findall(r'\.pm-profile-reward-main\s*>\s*p\s*\{([^{}]*)\}', css)
require(bool(rules), 'Reward paragraph rule not found in active app stylesheet')
for rule in rules:
    compact = re.sub(r'\s+', '', rule)
    require('var(--text-sm)/var(--line-sm)' in compact and 'var(--text-body)' not in compact,
            'Reward description must use centralized supporting typography, not body typography')
for name, value in [('text-sm', 'var(--pm-guide-text-meta)'), ('pm-guide-text-meta', 'var(--text-ui)'), ('text-ui', '.875rem')]:
    matches = re.findall(r'--' + name + r'\s*:\s*([^;}]+)', css)
    require(bool(matches) and all(re.sub(r'\s+', '', v) in (value, '0' + value) for v in matches),
            f'Unexpected centralized token --{name}')
print(f'Active CSS: {css_path.relative_to(build)}')
print(f'CSS SHA256: {hashlib.sha256(css_path.read_bytes()).hexdigest()}')
print('PROFILE REWARD BUILD VERIFIED (14px at a 16px root size)')
