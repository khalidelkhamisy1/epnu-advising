# Reel job - <job>
<!-- TEMPLATE: one per job in {{JOBS_DIR}}/<job>/JOB.md. Replace every <...>. -->

## Intake
- Talking take(s): <files>   - Screen recording(s): <files>
- Speech language: {{SPEECH_LANG}}   - Mirror: <yes/no>   - Public reel: <yes/no> (yes -> REEL-METHOD rule 10)
- CTA: <text or none>
- Approved claims (from {{CLAIMS_SOURCE}}): one line each in `reel/refs/claims.txt` as `claim | source`. Any number
  on screen that is not there and not said by the speaker fails `reel_check.py`.

## Beat plan (approved by owner: <date>)
| # | t0-t1 | sentence | screen moment | action | label |
|---|---|---|---|---|---|

## Review report (REEL-METHOD rule 12)
- Timestamps inspected: <list>
- Issues found -> fixes applied: <list>
- Cross-take joins: <list>   - Unclear words: <list>
- Face-visible share: <%>   - Sentences with no matching screen moment: <list>
- Render check: 1080x1920 <ok>, duration <s>, audio <ok>, loudness = voice <ok>
- Open concerns: <list>
- Owner approval: <date / pending>
