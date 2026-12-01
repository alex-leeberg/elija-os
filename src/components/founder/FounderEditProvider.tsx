export function FounderEditProvider({ children }: { children?: React.ReactNode }) { return <>{children}</>; }
export function useFounderEdit() { return { enabled: false, isFounder: false, toggle: () => {} }; }
