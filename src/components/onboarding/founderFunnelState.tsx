export function FounderFunnelProvider({ children }: { children?: React.ReactNode }) { return <>{children}</>; }
export function useFounderFunnel() { return { active: false, preview: null }; }
export function useFounderFunnelState() { return { active: false }; }
