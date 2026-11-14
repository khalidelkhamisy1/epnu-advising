# Brand Image Kit

Makes on-brand covers and logos with an AI image generator that only generates pixels. The main AI
session audits your old designs, writes one paste-ready prompt, and a script adds every word, the real
logo and the brand colors, then checks and fixes the result. Output: a cover (badge | divider | title
lockup) in two sizes and a square logo.

1. Unzip this folder into your project root (keep the name `brand-image-kit`).
2. Have ready: a folder of past designs, your logo files, brand colors, an image generator you can use.
3. Open Claude Code in the project and say: `Read brand-image-kit/START-HERE.md and follow it.`
4. It interviews you, shows a design, and builds nothing until you approve.
5. Needs Python 3.9+ and Pillow (asked before installing). Works best with `harness-kit`.

| File | For |
|---|---|
| `START-HERE.md` | the AI: install and run protocol |
| `IMAGE-METHOD.md` | everyone: roles, 15 rules with *Why:*, failure lessons |
| `templates/brand.json` | per-project config: title, font, colors, logo, sizes |
| `templates/GENERATOR-PROMPT.md` | the one prompt the owner pastes into the generator |
| `templates/PLAN.md` | per-project plan, owner decisions, QC log |
| `scripts/compose.py` | compose cover + logo; `--demo` layout check; `--selftest` |
