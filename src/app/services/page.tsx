import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { isFirestoreQuotaError } from "@/lib/firebase/errors";
import { formatMoney } from "@/lib/money";
import { getServiceCatalogPage } from "@/lib/service-catalog";
import { AnalyticsEvent } from "@/components/analytics-event";
import type { PublicServiceSemantics } from "@/lib/service-quality";

export const dynamic = "force-dynamic";
type Service = { id: string; name: string; category: string; min: number; max: number; refill: boolean; rate: number; semantics: PublicServiceSemantics };

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }): Promise<Metadata> {
  const { q = "", page = "1" } = await searchParams;
  return {
    title: "Social Media Marketing Services in Nigeria",
    description: "Compare Instagram, TikTok, YouTube, Facebook and other social media marketing services with current prices, limits and support options.",
    alternates: { canonical: "/services" },
    robots: q.trim() || Number(page) > 1 ? { index: false, follow: true } : { index: true, follow: true },
    openGraph: { title: "Social Media Marketing Services in Nigeria", description: "Browse current social media services, prices and order requirements.", url: "/services" },
  };
}

export default async function Services({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const { q = "", page: pageInput = "1" } = await searchParams;
  const requestedPage = Math.max(1, Number.parseInt(pageInput, 10) || 1);
  let services: Service[] = [];
  let page = requestedPage, total = 0, totalPages = 1, pageSize = 50;
  let unavailable = false;
  try {
    const result = await getServiceCatalogPage({ query: q, page: requestedPage, pageSize });
    services = result.items.map((item) => ({ id: item.id, name: item.name, category: item.category, min: item.min, max: item.max, refill: item.refill, rate: item.rateMinor, semantics: item.semantics }));
    ({ page, total, totalPages, pageSize } = result);
  } catch (error) {
    if (!isFirestoreQuotaError(error)) throw error;
    unavailable = true;
  }
  const groups = services.reduce((result, item) => {
    const current = result.get(item.category) || [];
    current.push(item);
    result.set(item.category, current);
    return result;
  }, new Map<string, Service[]>());
  const pageHref = (target: number) => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (target > 1) params.set("page", String(target));
    const query = params.toString();
    return `/services${query ? `?${query}` : ""}`;
  };

  return <><SiteHeader skipToMain /><main id="main-content" tabIndex={-1} className="shell" style={{ minHeight: "68vh", padding: "78px 0" }}>{q.trim() ? <><AnalyticsEvent event="service_search" parameters={{ result_count: total }} /><AnalyticsEvent event="search" parameters={{ search_term: q.trim(), result_count: total }} /></> : <AnalyticsEvent event="view_item_list" parameters={{ item_list_id: "public_services", item_list_name: "Public service catalogue", result_count: total }} />}
    <span className="eyebrow">Social media services in Nigeria</span>
    <h1 style={{ fontSize: "clamp(2.7rem,7vw,5rem)", letterSpacing: "-.055em", margin: "14px 0" }}>Find the right service for your goals.</h1>
    <p className="muted page-lead">Compare prices, limits and refill availability.</p>
    <form className="glass" action="/services" style={{ display: "flex", gap: 10, maxWidth: 820, margin: "32px 0", padding: 10, borderRadius: 16 }}>
      <input className="field" name="q" defaultValue={q} aria-label="Search services" placeholder="Search platform, category, service or ID" />
      <button className="btn primary">Search</button>
    </form>
    {unavailable ? <div className="glass card"><h2>Catalog temporarily unavailable</h2><p className="muted">Please check again shortly.</p></div> : services.length === 0 ? <div className="glass card"><h2>No services found</h2><p className="muted">Try a different search.</p></div> : <>
      <p className="muted">Showing {((page - 1) * pageSize + 1).toLocaleString("en-NG")}–{Math.min(page * pageSize, total).toLocaleString("en-NG")} of {total.toLocaleString("en-NG")} matching services</p>
      {Array.from(groups.entries()).map(([category, items]) => <section className="catalog-group" key={category}>
        <h2 className="catalog-title">{category} <span className="muted" style={{ fontSize: 13, fontWeight: 500 }}>· {items.length} services</span></h2>
        <div className="glass data-table-wrap catalog-table" tabIndex={0} role="region" aria-label="Service catalogue prices" style={{ borderRadius: "0 0 18px 18px" }}><table className="data-table"><thead><tr><th>ID</th><th>Service</th><th>Rate / 1,000</th><th>Minimum</th><th>Maximum</th><th>Refill</th><th></th></tr></thead><tbody>
          {items.map((item) => <tr key={item.id}><td>{item.id}</td><td className="catalog-service-name" style={{ maxWidth: 480 }}><Link href={`/services/${item.id}`}>{item.name}</Link>{item.semantics.variant ? <small className="service-variant">{item.semantics.variant}</small> : null}</td><td><strong>{formatMoney(BigInt(item.rate), "NGN")}</strong></td><td>{item.min.toLocaleString("en-NG")}</td><td>{item.max.toLocaleString("en-NG")}</td><td>{item.refill ? "Available" : "—"}</td><td><Link className="btn" href={`/services/${item.id}`}>Details</Link></td></tr>)}
        </tbody></table></div>
        <div className="mobile-service-list">{items.map((item) => <article className="glass card" key={item.id}><span className="eyebrow">ID {item.id}</span><h3 className="catalog-service-name" style={{ lineHeight: 1.45 }}><Link href={`/services/${item.id}`}>{item.name}</Link></h3>{item.semantics.variant ? <small className="service-variant">{item.semantics.variant}</small> : null}<strong style={{ display: "block", fontSize: 21, marginTop: 10 }}>{formatMoney(BigInt(item.rate), "NGN")} / 1,000</strong><p className="muted">Min {item.min.toLocaleString("en-NG")} · Max {item.max.toLocaleString("en-NG")} · Refill {item.refill ? "Yes" : "No"}</p><Link className="btn primary" href={`/services/${item.id}`}>View service details</Link></article>)}</div>
      </section>)}
      {totalPages > 1 ? <nav aria-label="Service catalogue pages" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginTop: 26 }}><span className="muted">Page {page.toLocaleString("en-NG")} of {totalPages.toLocaleString("en-NG")}</span><div style={{ display: "flex", gap: 10 }}>{page > 1 ? <Link className="btn" href={pageHref(page - 1)}>Previous</Link> : null}{page < totalPages ? <Link className="btn primary" href={pageHref(page + 1)}>Next</Link> : null}</div></nav> : null}
    </>}
  </main><SiteFooter /></>;
}
