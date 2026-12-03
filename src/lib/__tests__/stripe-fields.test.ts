import { describe, expect, it } from "vitest";
import { invoiceSubscriptionId, subscriptionPeriod } from "../stripe-fields";

const T1 = 1_700_000_000;
const T2 = 1_702_592_000;

describe("subscriptionPeriod", () => {
  it("reads the legacy top-level fields", () => {
    expect(subscriptionPeriod({ current_period_start: T1, current_period_end: T2 })).toEqual({
      start: new Date(T1 * 1000),
      end: new Date(T2 * 1000),
    });
  });

  it("falls back to item-level periods (API 2025-03-31+)", () => {
    const period = subscriptionPeriod({
      items: {
        data: [
          { current_period_start: T1 + 100, current_period_end: T2 },
          { current_period_start: T1, current_period_end: T2 + 100 },
        ],
      },
    });
    expect(period).toEqual({ start: new Date(T1 * 1000), end: new Date((T2 + 100) * 1000) });
  });

  it("returns nulls instead of the epoch when no period is present", () => {
    expect(subscriptionPeriod({})).toEqual({ start: null, end: null });
    expect(subscriptionPeriod({ items: { data: [] } })).toEqual({ start: null, end: null });
  });
});

describe("invoiceSubscriptionId", () => {
  it("reads the new parent.subscription_details shape", () => {
    expect(
      invoiceSubscriptionId({ parent: { subscription_details: { subscription: "sub_new" } } })
    ).toBe("sub_new");
    expect(
      invoiceSubscriptionId({ parent: { subscription_details: { subscription: { id: "sub_obj" } } } })
    ).toBe("sub_obj");
  });

  it("reads the legacy field", () => {
    expect(invoiceSubscriptionId({ subscription: "sub_old" })).toBe("sub_old");
  });

  it("returns null for invoices without a subscription", () => {
    expect(invoiceSubscriptionId({})).toBeNull();
    expect(invoiceSubscriptionId({ parent: null, subscription: null })).toBeNull();
  });
});
