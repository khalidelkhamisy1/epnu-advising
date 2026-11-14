# Generator prompt - copy everything inside the block to {{IMAGE_GENERATOR}}

<!-- TEMPLATE: the orchestrator fills SCENE and ICON from the reference audit (IMAGE-METHOD rules 1, 2, 5). -->

```
You are an image generator only. Your ONLY job: generate the 2 images below and save them.
Do NOT edit or create any other file, do NOT write code, do NOT add text to images,
do NOT suggest design changes. Generate, save with the exact filename, then stop and reply "done".

Save folder: {{PROJECT_DIR}}\gen\

HARD RULES (both images):
- NO text, letters, numbers, words, captions, watermarks or signatures anywhere.
- NO logos or brand marks ({{FORBIDDEN_MARKS}}).
- Any screen or sign shows abstract shapes only, never readable text.

IMAGE 1 -> save as: background.png  (16:9, at least 1920x1080)
{{SCENE}} The subject sits in the right half. The left 45% of the frame is calm, softly blurred and slightly darker, empty of
objects, to leave room for a title. Accents of {{ACCENT_COLOR}} and {{BASE_COLOR}} in the scene.
No text, no letters, no logos, no watermark.

IMAGE 2 -> save as: icon.png  (1:1, at least 1024x1024)
Flat vector icon, centered, on a solid plain background of exactly {{BASE_COLOR}}. {{ICON}}
Bold clean shapes, thick dark outlines, colors limited to {{ACCENT_COLOR}}, white and dark gray.
Readable at small size. Icon fills about 60% of the canvas. No text, no letters, no logos,
no gradient or shadow on the background.
```
