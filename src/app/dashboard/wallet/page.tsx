import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Toast } from "@/components/toast";
import { FundWallet } from "@/components/fund-wallet";
import { CryptoFunding } from "@/components/crypto-funding";
import { requireUser } from "@/lib/firebase/session";
import { ensureWallet } from "@/lib/firebase/wallet";
import { adminDb } from "@/lib/firebase/admin";
import { formatMoney } from "@/lib/money";
import { reconcilePendingFlutterwavePayment, reconcilePendingFlutterwavePayments } from "@/lib/payments/credit";
import { recheckFlutterwavePayment } from "./actions";

export const dynamic = "force-dynamic";
export default async function WalletPage({ searchParams }: { searchParams: Promise<{ payment?: string; reference?: string }> }) {
  const user = await requireUser();
  const { payment, reference } = await searchParams;
  let paymentStatus = payment;
  if (payment === "success" || payment === "pending") {
    if (reference) {
      const reconciliation = await reconcilePendingFlutterwavePayment(user.uid, reference);
      paymentStatus = reconciliation.credited ? "success" : "pending";
    } else {
      const credited = await reconcilePendingFlutterwavePayments(user.uid);
      paymentStatus = credited > 0 ? "success" : "pending";
    }
  }
  const db = adminDb();
  const [wallet, transactionSnapshot, cryptoSnapshot] = await Promise.all([
    ensureWallet(user.uid, "NGN"),
    db.collection("walletTransactions").where("userId", "==", user.uid).orderBy("createdAt", "desc").limit(5).get(),
    db.collection("cryptoDeposits").where("userId", "==", user.uid).limit(10).get(),
  ]);
  const data = wallet.data;
  const available = Number(data.availableMinor ?? data.balanceMinor ?? 0);
  const reserved = Number(data.reservedMinor ?? 0);
  const currency = String(data.currency || "NGN");
  const recent = transactionSnapshot.docs;
  const cryptoDeposits = cryptoSnapshot.docs.sort((a, b) => (b.get("createdAt")?.toMillis?.() || 0) - (a.get("createdAt")?.toMillis?.() || 0)).slice(0, 5);
  return <AppShell>{paymentStatus === "success" ? <Toast type="success" title="Payment verified" message="Your verified payment has been added to your wallet exactly once." /> : null}{paymentStatus === "pending" ? <Toast type="info" title="Verification in progress" message="If you were debited, don’t pay again. Allow at least one minute before rechecking the same reference." /> : null}{paymentStatus === "cancelled" || paymentStatus === "not_confirmed" ? <Toast type="info" title="Wallet credit not confirmed" message="If you were debited, don’t pay again. Check your Flutterwave reference below or contact support." /> : null}<span className="eyebrow">Payments and balance</span><h1 className="page-heading">Fund your wallet</h1><p className="muted page-lead">Choose card, bank transfer or crypto. Every payment is verified before funds enter your wallet.</p><div className="grid3"><article className="glass card stat-card"><span className="muted">Available balance</span><strong className="stat-value">{formatMoney(BigInt(available), currency)}</strong></article><article className="glass card stat-card"><span className="muted">Reserved for orders</span><strong className="stat-value">{formatMoney(BigInt(reserved), currency)}</strong></article><article className="glass card stat-card"><span className="muted">Wallet currency</span><strong className="stat-value">{currency}</strong></article></div><div className="form-grid" style={{ marginTop: 22 }}><section className="glass card"><span className="eyebrow">Card or bank transfer</span><h2>Pay with Flutterwave</h2><div className="notice" style={{ marginBottom: 20 }}>Enter the exact amount you want to add. Complete payment only on Flutterwave&apos;s secure checkout.</div><FundWallet /><div className="notice" style={{ marginTop: 20 }}><strong>Paid but your wallet hasn’t updated?</strong><p>Check the Social Booster payment reference (tx_ref) from your Flutterwave receipt. This does not start a new payment.</p><form action={recheckFlutterwavePayment} style={{ display: "grid", gap: 12 }}><label>Payment reference<input className="field" name="reference" maxLength={200} required /></label><div><button className="btn" type="submit">Check existing payment</button></div></form><p style={{ marginBottom: 0 }}>If it still doesn’t show, <Link href="/dashboard/support">contact support</Link>.</p></div></section><section className="glass card"><span className="eyebrow">Digital assets</span><h2>Pay with crypto</h2><div className="notice" style={{ marginBottom: 20 }}>Live quotes last 18 minutes. On-chain verification is automatic, and wallet credit follows a secure review.</div><CryptoFunding /></section></div><section className="glass card" style={{ marginTop: 22 }}><div className="section-head"><div><span className="eyebrow">Wallet</span><h2>Recent activity</h2></div><Link className="btn" href="/dashboard/transactions">View all</Link></div>{recent.length === 0 ? <p className="muted">No wallet activity yet.</p> : recent.map((doc) => { const item = doc.data(); const amount = Number(item.deltaMinor || 0); return <div key={doc.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "13px 0", borderBottom: "1px solid var(--line)" }}><span style={{ textTransform: "capitalize" }}>{String(item.type).replaceAll("_", " ")}</span><strong style={{ color: amount >= 0 ? "#6ee7b7" : "#fca5a5" }}>{amount >= 0 ? "+" : ""}{formatMoney(BigInt(amount), String(item.currency || "NGN"))}</strong></div>; })}</section>{cryptoDeposits.length ? <section className="glass data-table-wrap" style={{ marginTop: 22 }}><table className="data-table"><thead><tr><th>Crypto request</th><th>Network</th><th>Wallet credit</th><th>Transaction</th><th>Status</th></tr></thead><tbody>{cryptoDeposits.map((doc) => <tr key={doc.id}><td>#{doc.id.slice(0, 8)}</td><td>{String(doc.get("network") || "").replaceAll("_", " ")}</td><td>{formatMoney(BigInt(Number(doc.get("creditedNgnMinor") || doc.get("requestedNgnMinor") || 0)), "NGN")}</td><td>{doc.get("txHash") ? `${String(doc.get("txHash")).slice(0, 12)}…` : "Not submitted"}</td><td><span className="status-pill">{String(doc.get("status") || "pending") === "approved" ? "verified and credited" : String(doc.get("status") || "pending").replaceAll("_", " ")}</span></td></tr>)}</tbody></table></section> : null}</AppShell>;
}
