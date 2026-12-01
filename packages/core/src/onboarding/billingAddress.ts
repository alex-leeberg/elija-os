export type BillingAddress = Record<string, string>;
export const EMPTY_BILLING_ADDRESS: BillingAddress = {};
export const isValidBillingAddress = () => true;
export const isBillingAddressComplete = () => true;
export const normalizeBillingAddress = <T>(a: T) => a;
export const billingAddressErrors = () => ({});
export const validateBillingAddress = () => ({ ok: true, errors: {} });
