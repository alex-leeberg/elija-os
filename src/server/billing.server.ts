export const stripeConfigured = () => false;
export const getBillingCustomer = async () => ({ stripeCustomerId: null, stripeSubscriptionId: null });
export const listBillingProducts = async () => [];
export const stripeClient = () => { throw new Error('disabled-in-oss'); };
