import type { renderCampaignPreview } from "@/lib/marketing-queue";

export function EmailPreviews({ email }: { email: ReturnType<typeof renderCampaignPreview> }) {
  return <section className="glass card email-preview" aria-labelledby="rendered-email">
    <h2 id="rendered-email">Rendered email</h2>
    <p>Both views use the delivery template. The name and unsubscribe link are samples.</p>
    <div className="email-preview-grid">
      {(["Desktop", "Mobile"] as const).map((width) => <details key={width} open={width === "Desktop"}>
        <summary>{width} email preview</summary>
        <iframe title={`${width} rendered email`} className={width === "Mobile" ? "email-preview-mobile" : ""} sandbox="" referrerPolicy="no-referrer" srcDoc={email.html.replace("<head>", '<head><meta http-equiv="Content-Security-Policy" content="script-src \'none\'; object-src \'none\'; form-action \'none\'">')} />
      </details>)}
    </div>
    <details open><summary>Plain-text email</summary><pre>{email.text}</pre></details>
  </section>;
}
