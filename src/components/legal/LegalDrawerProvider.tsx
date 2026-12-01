export function LegalDrawerProvider({ children }: { children?: React.ReactNode }) { return <>{children}</>; }
export function useLegalDrawer() { return { openLegal: () => {}, openContact: () => {} }; }
