// scripts/syncPricing.mjs
// Pushes plans from data/price.json to the Firestore `pricing` collection.
//
//   node scripts/syncPricing.mjs embroidery          -> dry run (shows what would change)
//   node scripts/syncPricing.mjs vector --write      -> actually writes
//
// Existing docs of that category are updated in place (matched by id, else by price order)
// and their `previewItems` (sample images) are kept. Credentials come from .env.local
// (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY).
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import path from "path";
import dotenv from "dotenv";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: path.join(root, ".env.local"), quiet: true });

const WRITE = process.argv.includes("--write");
const category = process.argv.slice(2).find((a) => !a.startsWith("--"));
const allPlans = JSON.parse(readFileSync(path.join(root, "data/price.json"), "utf8"));

if (!category || !allPlans[category]) {
  console.error(`Usage: node scripts/syncPricing.mjs <${Object.keys(allPlans).join("|")}> [--write]`);
  process.exit(1);
}
const plans = allPlans[category];

initializeApp({
  credential: cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
  }),
});
const db = getFirestore();

const snap = await db.collection("pricing").where("category", "==", category).get();
const existing = snap.docs
  .map((d) => ({ docId: d.id, ...d.data() }))
  .sort((a, b) => (a.price ?? 0) - (b.price ?? 0));

console.log(`Found ${existing.length} existing ${category} docs:`);
existing.forEach((d) => console.log(`  - ${d.docId}: ${d.title} $${d.price}`));

const batch = db.batch();
plans.forEach((plan, i) => {
  // Prefer a doc with the same id, else the i-th cheapest existing doc, else a new doc.
  const match =
    existing.find((d) => d.docId === plan.id || d.docId === `${category}-${plan.id}`) ?? existing[i];
  const ref = db.collection("pricing").doc(match ? match.docId : `${category}-${plan.id}`);
  const { id: _id, ...fields } = plan;
  console.log(`${match ? "UPDATE" : "CREATE"} pricing/${ref.id} -> ${plan.title} $${plan.price}`);
  batch.set(ref, { ...fields, category }, { merge: true }); // merge keeps previewItems
});

if (WRITE) {
  await batch.commit();
  console.log(`\n✅ ${category} pricing written to Firestore.`);
} else {
  console.log("\n(dry run — re-run with --write to apply)");
}
process.exit(0);
