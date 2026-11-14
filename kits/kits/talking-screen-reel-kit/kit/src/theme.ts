import { loadFont as loadReadex } from "@remotion/google-fonts/ReadexPro";
import { loadFont as loadPlex } from "@remotion/google-fonts/IBMPlexSansArabic";

/** Headlines / kinetic type (Arabic tech look). */
export const display = loadReadex("normal", { weights: ["400", "600", "700"], subsets: ["arabic", "latin"] }).fontFamily;

/**
 * Product UI font. REPLACE with the real product's font if it is a Google font
 * (inspect the recordings: Cairo, Tajawal, IBM Plex Sans Arabic, Inter, Almarai…).
 */
export const ui = loadPlex("normal", { weights: ["400", "500", "600", "700"], subsets: ["arabic", "latin"] }).fontFamily;

export const C = {
  // ── video world (dark Arabic-tech) — keep
  night: "#05071A",
  deep: "#0A0D2C",
  ink: "#EEF0FF",
  inkDim: "rgba(220,224,255,0.62)",
  neon: "#7C6CFF",
  cyan: "#38E1FF",
  magenta: "#C35BFF",
  gold: "#F5C46B",
  // ── product UI — REPLACE with colours sampled from the recordings (scripts/color_at.sh)
  appBg: "#F4F5FB",
  card: "#FFFFFF",
  line: "#E7E8F3",
  text: "#151832",
  sub: "#6B6F8E",
  primary: "#4F46E5",
  primarySoft: "#ECEBFF",
  green: "#10B981",
  greenSoft: "#E3F8EF",
  red: "#EF4444",
  redSoft: "#FDECEC",
  amber: "#F59E0B",
  amberSoft: "#FEF3DC",
};
