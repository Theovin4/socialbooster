import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/app-shell";
import { NewOrderForm } from "@/components/new-order-form";
import { SiteNavLinks } from "@/components/site-navigation";

const { pathname } = vi.hoisted(() => ({ pathname: vi.fn<() => string>() }));
vi.mock("next/navigation", () => ({ usePathname: pathname, useRouter: () => ({}) }));

describe("UI-only navigation and modal contracts", () => {
  it("identifies the current public section, including nested guide routes", () => {
    pathname.mockReturnValue("/blog/example-guide");
    const html = renderToStaticMarkup(<SiteNavLinks mobile />);
    expect(html).toContain('aria-label="Mobile site navigation"');
    expect(html).toMatch(/<a[^>]*aria-current="page"[^>]*href="\/blog"[^>]*>Guides<\/a>/);
    expect(html).toContain('href="/login"');
  });

  it("renders the existing customer destinations and no admin links in the customer shell", () => {
    pathname.mockReturnValue("/dashboard/orders/example-order");
    const html = renderToStaticMarkup(<AppShell><h1>Example customer page</h1></AppShell>);
    expect(html).toContain('href="#portal-main"');
    expect(html).toContain('id="portal-main"');
    expect(html).toMatch(/<a[^>]*aria-current="page"[^>]*href="\/dashboard\/orders"/);
    for (const route of ["wallet", "refills", "mass-order", "referrals", "api", "support"]) expect(html).toContain(`href="/dashboard/${route}"`);
    expect(html).not.toContain('href="/admin');
    expect(html).toMatch(/<dialog[^>]*aria-label="Customer navigation"/);
  });

  it("keeps existing finance, provider and acquisition destinations in the admin shell", () => {
    pathname.mockReturnValue("/admin/email-marketing/campaigns");
    const html = renderToStaticMarkup(<AppShell admin><h1>Example admin page</h1></AppShell>);
    expect(html).toMatch(/<dialog[^>]*aria-label="Admin navigation"/);
    expect(html).toMatch(/<a[^>]*aria-current="page"[^>]*href="\/admin\/email-marketing"/);
    for (const route of ["finance", "transactions", "provider", "acquisition", "operations", "seo"]) expect(html).toContain(`href="/admin/${route}"`);
    expect(html).not.toContain('href="/dashboard');
  });

  it("keeps the order field contract while associating the picker with a native dialog", () => {
    const action = vi.fn(async () => ({ status: "idle" as const, message: "" }));
    const html = renderToStaticMarkup(<NewOrderForm services={[]} action={action} />);
    expect(html).toMatch(/<input[^>]*type="hidden"[^>]*name="serviceId"|<input[^>]*name="serviceId"[^>]*type="hidden"/);
    expect(html).toContain('aria-controls="order-service-picker"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toMatch(/<dialog[^>]*id="order-service-picker"/);
    expect(action).not.toHaveBeenCalled();
  });
});
