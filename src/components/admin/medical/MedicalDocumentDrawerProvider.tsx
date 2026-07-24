import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

import { MedicalDocumentDrawer } from "@/components/admin/medical/MedicalDocumentDrawer";

type OpenOpts = { readOnly?: boolean };

type Ctx = {
  openDocument: (id: string, activeDate?: string | null, opts?: OpenOpts) => void;
  closeDocument: () => void;
};

const MedicalDocumentDrawerContext = createContext<Ctx | null>(null);

export const OPEN_DOC_EVENT = "bear:open-document";
export const DOC_CLOSED_EVENT = "bear:document-closed";

export function MedicalDocumentDrawerProvider({ children }: { children: ReactNode }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [activeDate, setActiveDate] = useState<string | null>(null);
  const [readOnly, setReadOnly] = useState(false);

  const openDocument = useCallback((id: string, date?: string | null, opts?: OpenOpts) => {
    setOpenId(id);
    setActiveDate(date ?? null);
    setReadOnly(opts?.readOnly === true);
  }, []);
  const closeDocument = useCallback(() => {
    setOpenId((prev) => {
      if (prev) {
        try {
          window.dispatchEvent(new CustomEvent(DOC_CLOSED_EVENT, { detail: { documentId: prev } }));
        } catch {
          /* no-op */
        }
      }
      return null;
    });
    setActiveDate(null);
    setReadOnly(false);
  }, []);

  useEffect(() => {
    function handler(ev: Event) {
      const detail = (ev as CustomEvent<{ documentId?: string; activeDate?: string | null; readOnly?: boolean }>).detail;
      if (detail?.documentId) {
        setOpenId(detail.documentId);
        setActiveDate(detail.activeDate ?? null);
        setReadOnly(detail.readOnly === true);
      }
    }
    window.addEventListener(OPEN_DOC_EVENT, handler as EventListener);
    return () => window.removeEventListener(OPEN_DOC_EVENT, handler as EventListener);
  }, []);

  return (
    <MedicalDocumentDrawerContext.Provider value={{ openDocument, closeDocument }}>
      {children}
      <MedicalDocumentDrawer documentId={openId} activeDate={activeDate} onClose={closeDocument} readOnly={readOnly} />
    </MedicalDocumentDrawerContext.Provider>
  );
}

export function useMedicalDocumentDrawer(): Ctx {
  const ctx = useContext(MedicalDocumentDrawerContext);
  if (!ctx) {
    return {
      openDocument: (id, activeDate, opts) =>
        window.dispatchEvent(
          new CustomEvent(OPEN_DOC_EVENT, {
            detail: { documentId: id, activeDate: activeDate ?? null, readOnly: opts?.readOnly === true },
          }),
        ),
      closeDocument: () => {},
    };
  }
  return ctx;
}

export function dispatchOpenDocument(
  documentId: string,
  activeDate?: string | null,
  opts?: OpenOpts,
) {
  window.dispatchEvent(
    new CustomEvent(OPEN_DOC_EVENT, {
      detail: { documentId, activeDate: activeDate ?? null, readOnly: opts?.readOnly === true },
    }),
  );
}
