/**
 * THE ONLY PLACE WHERE ON-SCREEN DATA LIVES.
 *
 * Every name, company, project, amount, phone, e-mail, URL, date and file name that
 * appears in the video comes from this file. All of it must be invented and must NOT
 * match anything seen in the user's screen recordings (see references/data-scrub.md).
 * After editing, run:  python3 scripts/scrub_check.py refs/forbidden.txt src
 *
 * UI LABELS (menu items, tab names, button texts, column headers) are NOT data — copy
 * them exactly from the real product (refs/ui-spec.md) so the UI stays identical.
 *
 * The values below are placeholders for the starter example — replace them per project.
 */

export const BRAND = {
  name: "Nova Desk", // what is written on screen (logo, sidebar, outro)
  nameIsLatin: true,
  spoken: "Nova Desk", // how the VO says it — must be the SAME name as on screen
  domain: "app.novadesk.io", // fake domain for the browser bar
  cta: "Book a free demo",
  ctaSub: "Link in bio",
};

export const USER = { name: "Sam Carter", initial: "S" };

/** Navigation copied from the real product (labels + order + icons). */
export const NAV: { label: string; icon: string; path: string }[] = [
  { label: "Dashboard", icon: "LayoutGrid", path: "dashboard" },
  { label: "Clients", icon: "Users", path: "clients" },
  { label: "Invoices", icon: "Receipt", path: "invoices" },
  { label: "Reports", icon: "BarChart3", path: "reports" },
  { label: "Settings", icon: "Settings", path: "settings" },
];

export const STATS = [
  { label: "Total revenue", value: 482500, tone: "green" as const },
  { label: "Total expenses", value: 216300, tone: "red" as const },
  { label: "Net profit", value: 266200, tone: "primary" as const },
];

export const PEOPLE = [
  { name: "Lena Brooks", role: "Client", color: "#4F46E5" },
  { name: "Orbit Supplies Co.", role: "Supplier", color: "#0EA5E9" },
  { name: "Omar Reed", role: "Engineer", color: "#059669" },
];
