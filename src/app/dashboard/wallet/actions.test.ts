import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ requireUser: vi.fn(), reconcile: vi.fn(), redirect: vi.fn() }));
vi.mock("@/lib/firebase/session", () => ({ requireUser: mocks.requireUser }));
vi.mock("@/lib/payments/credit", () => ({ reconcilePendingFlutterwavePayment: mocks.reconcile }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

import { recheckFlutterwavePayment } from "./actions";

const reference = "flw_reference_12345678";
const form = () => {
  const data = new FormData();
  data.set("reference", ` ${reference} `);
  data.set("userId", "not-the-signed-in-user");
  data.set("amountMinor", "500000000");
  return data;
};

describe("signed-in wallet payment recheck", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.requireUser.mockResolvedValue({ uid: "signed-in-user" });
    mocks.redirect.mockImplementation((destination: string) => { throw new Error(destination); });
  });

  it("uses the authenticated user and ignores client-supplied owner and amount", async () => {
    mocks.reconcile.mockResolvedValue({ credited: true, status: "paid" });
    await expect(recheckFlutterwavePayment(form())).rejects.toThrow(`/dashboard/wallet?payment=success&reference=${reference}`);
    expect(mocks.reconcile).toHaveBeenCalledExactlyOnceWith("signed-in-user", reference);
  });

  it("does not verify payments for a signed-out caller", async () => {
    mocks.requireUser.mockRejectedValue(new Error("sign in required"));
    await expect(recheckFlutterwavePayment(form())).rejects.toThrow("sign in required");
    expect(mocks.reconcile).not.toHaveBeenCalled();
  });

  it.each(["unknown", "invalid", "pending"])("shows the same safe message for %s checks", async (status) => {
    mocks.reconcile.mockResolvedValue({ credited: false, status });
    await expect(recheckFlutterwavePayment(form())).rejects.toThrow("/dashboard/wallet?payment=not_confirmed");
  });
});
