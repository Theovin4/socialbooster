"use client";

import Link from "next/link";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="shell auth-frame"><section className="glass card recovery-panel"><span className="eyebrow">Temporary issue</span><h1>This page could not load</h1><p className="muted">Try loading the page again. If the error came after submitting a payment or order, check your activity before submitting it again.</p><div className="recovery-actions"><button type="button" className="btn primary" onClick={reset}>Reload this view</button><Link className="btn" href="/contact">Contact support</Link></div></section></main>;
}
