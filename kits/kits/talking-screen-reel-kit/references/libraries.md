# Motion libraries for a code film

Rule: a library earns its place only if `render.mjs purity` passes with it. Pin exact versions. Check the licence before
a client job: "free and open" in a post is not a licence. Facts as of 2026-10 from each package's registry entry or
repository; re-check before relying on them.

| Library | Job | Licence | Under `renderAt(t)` |
|---|---|---|---|
| GSAP 3.15 | timelines, type, easing | own no-charge licence, not open source | **Passed.** Only a paused timeline, `tl.time(t, false)` |
| Three.js 0.186 | 3D | MIT | **Passed.** `preserveDrawingBuffer: true`, `setPixelRatio(1)` |
| Postprocessing 6.39 | bloom, glitch, aberration | Zlib | **Passed** with bloom; `composer.render(0)`. Effects with their own time need it passed in. Needs three < 0.187 |
| Flubber 0.4 | shape morph | MIT | **Passed.** Pure function of 0..1; loads as a global script |
| Rough.js 4.6 | hand-drawn look | MIT | **Passed.** Always pass `seed` |
| Theatre.js core 0.7 | camera and keyframe timelines | Apache-2.0 (Studio editor is AGPL-3.0) | Not tested: needs a bundler; last release 2024. Use core only |
| ShaderGradient (React) 2.4 | mesh gradients | MIT | Not tested: needs React + a bundler, so it suits a Remotion job. Its time must be driven by `t` |
| LYGIA | GLSL noise, chrome | Prosperity + Patron: commercial use needs a paid arrangement | Not installed. GLSL functions are pure, so a licence is the only obstacle |
| WebGL Fluid Simulation | smoke | MIT | Not tested. Feedback simulation: state builds frame on frame, so it breaks rule 5. Bake it to a clip, or pre-roll with a fixed step from frame 0 |
| tsParticles 4 | bursts, confetti | MIT | Not tested. Runs its own stepped engine; closed-form particles (template) are usually shorter |
| Hydra | live-coded visuals | AGPL | Not tested. Built for live performance; a commercial film needs a look at the AGPL first |
| Blender | 3D shatter, real light | GPL | Separate app and large install; renders frames outside the browser. Add as a clip when a shot needs it |

Pre-roll or a baked clip keeps a stateful library usable, at the cost of instant seek: say so in the brief.
