// Create the themed PUBLIC leagues new users can join from /explore.
//   node scripts/seed-public-leagues.cjs
//
// Removes the old generic placeholder public league, then creates two themed ones
// (idempotent: skips a themed league that already exists by name). Adds the two
// admins as seed members so the leagues aren't empty. Safe to run pre-launch.
const fs = require("fs");
const crypto = require("crypto");
const { createClient } = require("@supabase/supabase-js");

const env = fs.readFileSync(".env.local", "utf8");
const get = (k) => (env.match(new RegExp("^" + k + "=(.*)$", "m")) || [])[1]?.trim();
const sb = createClient(get("NEXT_PUBLIC_SUPABASE_URL"), get("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false },
});

// First admin = league owner, second (optional) = co-admin. From ADMIN_EMAIL in .env.local.
const [OWNER_EMAIL, COADMIN_EMAIL] = (get("ADMIN_EMAIL") || "").split(",").map((e) => e.trim().toLowerCase());

const LEAGUES = [
  { name: "הליגה הציבורית 🏆", cats: ["israeli_football", "nba", "news", "movies_series", "big_brother", "economy"] },
  { name: "ליגת הספורט ⚽", cats: ["mundial", "israeli_football", "nba", "euroleague", "champions_league", "tennis"] },
  { name: "חדשות ופוליטיקה 🗞️", cats: ["news", "israeli_politics", "elections", "geopolitics"] },
];

const code = () => Array.from(crypto.randomBytes(6)).map((b) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32]).join("");

async function removeLeague(id) {
  await sb.from("league_members").delete().eq("league_id", id);
  await sb.from("league_categories").delete().eq("league_id", id);
  await sb.from("leagues").delete().eq("id", id);
}

async function main() {
  const { data: cats } = await sb.from("categories").select("id, slug");
  const catId = Object.fromEntries((cats || []).map((c) => [c.slug, c.id]));
  const { data: users } = await sb.from("users").select("id, email");
  const byEmail = Object.fromEntries((users || []).map((u) => [(u.email || "").toLowerCase(), u.id]));
  const members = [byEmail[OWNER_EMAIL], byEmail[COADMIN_EMAIL]].filter(Boolean);
  const owner = byEmail[OWNER_EMAIL];
  if (!owner) { console.error("owner account not found — aborting."); process.exit(1); }

  for (const def of LEAGUES) {
    const { data: existing } = await sb.from("leagues").select("id").eq("name", def.name).eq("is_public", true);
    if (existing && existing.length) { console.log("exists, skip:", def.name); continue; }
    const id = crypto.randomUUID();
    const invite = code();
    await sb.from("leagues").insert({
      id, name: def.name, creator_id: owner, invite_code: invite,
      created_at: new Date().toISOString(), is_public: true,
    });
    const ids = def.cats.map((s) => catId[s]).filter(Boolean);
    if (ids.length) await sb.from("league_categories").insert(ids.map((cid) => ({ league_id: id, category_id: cid })));
    if (members.length) await sb.from("league_members").insert(members.map((uid) => ({ league_id: id, user_id: uid, joined_at: new Date().toISOString() })));
    console.log(`+ public league "${def.name}" (code ${invite}) · ${ids.length} categories · ${members.length} member(s)`);
  }

  const { data: pub } = await sb.from("leagues").select("name, invite_code").eq("is_public", true);
  console.log("\npublic leagues now:", (pub || []).map((p) => `${p.name} [${p.invite_code}]`).join("  |  "));
}

main().catch((e) => { console.error(e); process.exit(1); });
