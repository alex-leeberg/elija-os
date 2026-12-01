import { createServerFn } from "@tanstack/react-start";
export const getBillingStateFn = createServerFn({ method: "POST" }).handler(async () => ({ setupPaidAt: "2026-01-01T00:00:00Z", stripeReady: false, hasCustomer: false }));
export const createTopUpCheckoutFn = createServerFn({ method: "POST" }).handler(async () => ({ url: null }));
export const getPricingFn = createServerFn({ method: "POST" }).handler(async () => ({ plans: [] }));
