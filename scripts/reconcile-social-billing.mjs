import {
  billingMode,
  reconcileBilling,
} from "../src/backend/services/socialBilling.js";
import { getSupabaseAdmin } from "../src/backend/utils/supabaseClient.js";
// The production free tier only trims old extraction receipts. It has no RevenueCat customers to refresh.
const mode = billingMode();
if (mode === "off" || (mode === "full" && !process.env.REVENUECAT_SECRET_API_KEY))
  throw new Error("Configure sandbox billing or the free tier before running reconciliation.");
const cutoff = new Date();
cutoff.setUTCDate(1);
cutoff.setUTCMonth(cutoff.getUTCMonth() - 1);
const { error } = await getSupabaseAdmin()
  .from("billing_extractions")
  .delete()
  .lt("period_start", cutoff.toISOString().slice(0, 10));
if (error) throw new Error("Billing history retention failed");
const summary = mode === "full" ? await reconcileBilling() : { processed: 0, failed: 0 };
console.log(JSON.stringify(summary));
if (summary.failed) process.exitCode = 1;
