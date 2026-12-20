# STATE.md
STATUS: IN_PROGRESS
CURRENT_MILESTONE: M5
COMPLETED_MILESTONES: [M1, M2, M3, M4]
LAST_VERIFICATION: PASS (M1-M4)

## Next Action
Implement Milestone M5 in `SPEC.md` and `DESIGN.md`: rebrand everything to `tether`, add `extension/icon.svg` and `docs/favicon.svg`, set AMO `140.0`/`142.0` min versions, and pass `./scripts/verify.sh --final`.

## Lessons Learned
- Folder renamed to `~/Projects/tether`.
- `gecko.strict_min_version` must be `140.0` and `gecko_android.strict_min_version` must be `142.0` for 0 warnings on AMO.
