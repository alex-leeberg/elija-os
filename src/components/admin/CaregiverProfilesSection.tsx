import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";

import {
  deleteCaregiverProfileFn,
  getCaregiverEmergencyContactFn,
  listCaregiverProfilesFn,
  upsertCaregiverProfileFn,
} from "@/server/caregiverProfiles.functions";
import { getCaregiverIdentityGraphFn } from "@/server/identityGraph.functions";
import { listParentPhonesFn } from "@/server/parentPhones.functions";
import { NumberDrawerField } from "@/components/ui/number-drawer-field";

type IdentityNode = {
  caregiverId: string;
  hasUserAccount: boolean;
  userEmail: string | null;
  appRole: "admin" | "caregiver" | null;
  hasPhone: boolean;
  phoneE164: string | null;
  isStub: boolean;
  completeness: number;
};

type Profile = {
  id: string;
  role: "father" | "mother" | "caregiver" | "other";
  displayName: string;
  pronouns: string | null;
  timezone: string;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  preferredChannel: "web" | "sms" | "either";
  preferredLanguage: "de" | "en";
  commStyle: string | null;
  responsibilities: string[];
  goals: string | null;
  escalationPriority: number;
  linkedPhoneId: string | null;
};

type PhoneRow = { id: string; phoneE164: string; displayName: string | null };

type DraftState = {
  id: string | null;
  role: Profile["role"];
  displayName: string;
  pronouns: string;
  timezone: string;
  quietHoursStart: string;
  quietHoursEnd: string;
  preferredChannel: Profile["preferredChannel"];
  preferredLanguage: Profile["preferredLanguage"];
  commStyle: string;
  responsibilitiesText: string;
  goals: string;
  escalationPriority: number;
  linkedPhoneId: string | null;
  /** Encrypted at rest; loaded on demand when editing. */
  emergencyContact: string;
};

const EMPTY: DraftState = {
  id: null,
  role: "father",
  displayName: "",
  pronouns: "",
  timezone: "Europe/Berlin",
  quietHoursStart: "22:00",
  quietHoursEnd: "07:00",
  preferredChannel: "either",
  preferredLanguage: "de",
  commStyle: "",
  responsibilitiesText: "",
  goals: "",
  escalationPriority: 100,
  linkedPhoneId: null,
  emergencyContact: "",
};

function profileToDraft(p: Profile): DraftState {
  return {
    id: p.id,
    role: p.role,
    displayName: p.displayName,
    pronouns: p.pronouns ?? "",
    timezone: p.timezone,
    quietHoursStart: p.quietHoursStart?.slice(0, 5) ?? "22:00",
    quietHoursEnd: p.quietHoursEnd?.slice(0, 5) ?? "07:00",
    preferredChannel: p.preferredChannel,
    preferredLanguage: p.preferredLanguage,
    commStyle: p.commStyle ?? "",
    responsibilitiesText: p.responsibilities.join(", "),
    goals: p.goals ?? "",
    escalationPriority: p.escalationPriority,
    linkedPhoneId: p.linkedPhoneId,
    emergencyContact: "",
  };
}

type Props = { getAccessToken: () => Promise<string>; isAdmin: boolean };

export function CaregiverProfilesSection({ getAccessToken, isAdmin }: Props) {
  const listFn = useServerFn(listCaregiverProfilesFn);
  const upsertFn = useServerFn(upsertCaregiverProfileFn);
  const deleteFn = useServerFn(deleteCaregiverProfileFn);
  const listPhonesFn = useServerFn(listParentPhonesFn);
  const identityFn = useServerFn(getCaregiverIdentityGraphFn);
  const emergencyFn = useServerFn(getCaregiverEmergencyContactFn);

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [phones, setPhones] = useState<PhoneRow[]>([]);
  const [identity, setIdentity] = useState<Map<string, IdentityNode>>(new Map());
  const [draft, setDraft] = useState<DraftState>(EMPTY);
  const [status, setStatus] = useState<"loading" | "idle" | "saving" | "error">("loading");
  const [message, setMessage] = useState("");

  const phoneOptions = useMemo(() => phones, [phones]);

  async function refresh() {
    try {
      const accessToken = await getAccessToken();
      const [list, phoneList, graph] = await Promise.all([
        listFn({ data: { accessToken } }) as Promise<Profile[]>,
        listPhonesFn({ data: { accessToken } }) as Promise<PhoneRow[]>,
        identityFn({ data: { accessToken } }) as Promise<{ nodes: IdentityNode[] }>,
      ]);
      setProfiles(list);
      setPhones(phoneList);
      setIdentity(new Map(graph.nodes.map((n) => [n.caregiverId, n])));
      setStatus("idle");
    } catch (err) {
      console.error("[caregivers] load failed", err);
      setStatus("error");
      setMessage("Could not load caregivers.");
    }
  }

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Wave 5.1 · Batch C — the emergency contact is encrypted at rest and is
   * therefore never part of the list payload; fetch it on demand for the
   * authorised editor.
   */
  async function handleEdit(p: Profile) {
    setDraft(profileToDraft(p));
    try {
      const accessToken = await getAccessToken();
      const res = (await emergencyFn({ data: { accessToken, id: p.id } })) as {
        emergencyContact: string | null;
        available: boolean;
      };
      setDraft((d) => (d.id === p.id ? { ...d, emergencyContact: res.emergencyContact ?? "" } : d));
    } catch (err) {
      console.error("[caregivers] emergency contact load failed", err);
    }
  }

  async function handleSave() {
    if (!draft.displayName.trim()) {
      setStatus("error");
      setMessage("Display name is required.");
      return;
    }
    setStatus("saving");
    setMessage("");
    try {
      const accessToken = await getAccessToken();
      const responsibilities = draft.responsibilitiesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const list = (await upsertFn({
        data: {
          accessToken,
          id: draft.id,
          role: draft.role,
          displayName: draft.displayName.trim(),
          pronouns: draft.pronouns.trim() || null,
          timezone: draft.timezone.trim() || "Europe/Berlin",
          quietHoursStart: draft.quietHoursStart || null,
          quietHoursEnd: draft.quietHoursEnd || null,
          preferredChannel: draft.preferredChannel,
          preferredLanguage: draft.preferredLanguage,
          commStyle: draft.commStyle.trim() || null,
          responsibilities,
          goals: draft.goals.trim() || null,
          escalationPriority: draft.escalationPriority,
          linkedPhoneId: draft.linkedPhoneId,
          emergencyContact: draft.emergencyContact.trim() || null,
        },
      })) as Profile[];
      setProfiles(list);
      setDraft(EMPTY);
      setStatus("idle");
      setMessage("Caregiver saved.");
    } catch (err) {
      console.error("[caregivers] save failed", err);
      setStatus("error");
      setMessage("Could not save caregiver.");
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Remove this caregiver profile?")) return;
    setStatus("saving");
    try {
      const accessToken = await getAccessToken();
      const list = (await deleteFn({ data: { accessToken, id } })) as Profile[];
      setProfiles(list);
      if (draft.id === id) setDraft(EMPTY);
      setStatus("idle");
      setMessage("Removed.");
    } catch (err) {
      console.error("[caregivers] delete failed", err);
      setStatus("error");
      setMessage("Could not remove.");
    }
  }

  return (
    <div className="rounded-3xl border border-border glass-slate p-6 text-card-foreground">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h3 className="text-xl font-semibold tracking-normal">Caregivers (Bear profiles)</h3>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Tells the proactive AI <em>who</em> it&apos;s talking to, <em>how</em> to phrase
            things, and <em>when</em> to escalate. Each caregiver can be linked to a registered
            phone number for SMS routing.
          </p>
        </div>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {status === "loading"
            ? "Loading…"
            : status === "saving"
              ? "Saving…"
              : status === "error"
                ? message || "Error"
                : message || ""}
        </p>
      </div>

      <ul className="mt-5 space-y-3">
        {profiles.map((p) => (
          <li
            key={p.id}
            className="flex flex-col gap-2 rounded-2xl border border-border bg-background p-4 sm:flex-row sm:items-start sm:justify-between"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">
                {p.displayName}{" "}
                <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {p.role}
                </span>
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {p.preferredChannel} · {p.preferredLanguage} · prio {p.escalationPriority} · quiet{" "}
                {(p.quietHoursStart ?? "—").slice(0, 5)}–{(p.quietHoursEnd ?? "—").slice(0, 5)} ·{" "}
                {p.timezone}
              </p>
              {p.responsibilities.length ? (
                <p className="mt-1 text-sm text-muted-foreground">
                  Roles: {p.responsibilities.join(", ")}
                </p>
              ) : null}
              {p.commStyle ? (
                <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                  Style: {p.commStyle}
                </p>
              ) : null}
            </div>
            {isAdmin ? (
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => void handleEdit(p)}
                  className="inline-flex h-9 items-center justify-center rounded-full border border-border bg-background px-3 text-sm font-semibold text-foreground transition-colors hover:bg-accent"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(p.id)}
                  disabled={status === "saving"}
                  className="inline-flex h-9 items-center justify-center rounded-full border border-border bg-background px-3 text-sm font-semibold text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50"
                >
                  Remove
                </button>
              </div>
            ) : null}
          </li>
        ))}
        {profiles.length === 0 && status !== "loading" ? (
          <li className="text-sm text-muted-foreground">
            No caregivers yet. Add one below so the Bear knows who to talk to.
          </li>
        ) : null}
      </ul>

      {isAdmin ? (
        <div className="mt-6 space-y-4 rounded-2xl border border-dashed border-border bg-background/60 p-4">
          <p className="text-sm font-semibold text-foreground">
            {draft.id ? "Edit caregiver" : "Add caregiver"}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm font-semibold text-muted-foreground">
              Display name
              <input
                value={draft.displayName}
                onChange={(e) => setDraft((d) => ({ ...d, displayName: e.target.value.slice(0, 80) }))}
                placeholder="Papa Marc"
                className="h-11 rounded-xl border border-border bg-background px-3 text-sm font-medium text-foreground outline-none focus:border-primary"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold text-muted-foreground">
              Role
              <select
                value={draft.role}
                onChange={(e) => setDraft((d) => ({ ...d, role: e.target.value as Profile["role"] }))}
                className="h-11 rounded-xl border border-border bg-background px-3 text-sm font-medium text-foreground outline-none focus:border-primary"
              >
                <option value="father">Father</option>
                <option value="mother">Mother</option>
                <option value="caregiver">Caregiver</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold text-muted-foreground">
              Pronouns
              <input
                value={draft.pronouns}
                onChange={(e) => setDraft((d) => ({ ...d, pronouns: e.target.value.slice(0, 40) }))}
                placeholder="he/him"
                className="h-11 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold text-muted-foreground">
              Timezone
              <input
                value={draft.timezone}
                onChange={(e) => setDraft((d) => ({ ...d, timezone: e.target.value.slice(0, 60) }))}
                placeholder="Europe/Berlin"
                className="h-11 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold text-muted-foreground">
              Preferred channel
              <select
                value={draft.preferredChannel}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, preferredChannel: e.target.value as Profile["preferredChannel"] }))
                }
                className="h-11 rounded-xl border border-border bg-background px-3 text-sm font-medium text-foreground outline-none focus:border-primary"
              >
                <option value="either">Either (web + SMS)</option>
                <option value="web">Web only</option>
                <option value="sms">SMS only</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold text-muted-foreground">
              Language
              <select
                value={draft.preferredLanguage}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, preferredLanguage: e.target.value as "de" | "en" }))
                }
                className="h-11 rounded-xl border border-border bg-background px-3 text-sm font-medium text-foreground outline-none focus:border-primary"
              >
                <option value="de">Deutsch</option>
                <option value="en">English</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold text-muted-foreground">
              Quiet hours start
              <NumberDrawerField
                variant="time"
                value={draft.quietHoursStart}
                onChange={(v) => setDraft((d) => ({ ...d, quietHoursStart: (v as string) ?? "" }))}
                triggerClassName="h-11 w-full rounded-xl border-border bg-background px-3"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold text-muted-foreground">
              Quiet hours end
              <NumberDrawerField
                variant="time"
                value={draft.quietHoursEnd}
                minTime={draft.quietHoursStart || undefined}
                onChange={(v) => setDraft((d) => ({ ...d, quietHoursEnd: (v as string) ?? "" }))}
                triggerClassName="h-11 w-full rounded-xl border-border bg-background px-3"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold text-muted-foreground">
              Escalation priority (1 = first)
              <NumberDrawerField
                variant="integer"
                value={draft.escalationPriority}
                onChange={(v) =>
                  setDraft((d) => ({
                    ...d,
                    escalationPriority: v == null ? 100 : Math.max(1, Math.min(999, Number(v))),
                  }))
                }
                min={1}
                max={999}
                step={1}
                triggerClassName="h-11 w-full rounded-xl border-border bg-background px-3"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold text-muted-foreground">
              Linked phone (for SMS)
              <select
                value={draft.linkedPhoneId ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, linkedPhoneId: e.target.value || null }))}
                className="h-11 rounded-xl border border-border bg-background px-3 text-sm font-medium text-foreground outline-none focus:border-primary"
              >
                <option value="">— none —</option>
                {phoneOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.phoneE164} {p.displayName ? `(${p.displayName})` : ""}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="flex flex-col gap-1 text-sm font-semibold text-muted-foreground">
            Responsibilities (comma-separated tags)
            <input
              value={draft.responsibilitiesText}
              onChange={(e) =>
                setDraft((d) => ({ ...d, responsibilitiesText: e.target.value.slice(0, 400) }))
              }
              placeholder="morning_routine, medical, school"
              className="h-11 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-muted-foreground">
            Communication style (how the AI should phrase things to this caregiver)
            <textarea
              value={draft.commStyle}
              onChange={(e) => setDraft((d) => ({ ...d, commStyle: e.target.value.slice(0, 1000) }))}
              placeholder="Terse, action-oriented. No fluff. Lead with the ask."
              rows={2}
              className="rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-muted-foreground">
            Personal goals
            <textarea
              value={draft.goals}
              onChange={(e) => setDraft((d) => ({ ...d, goals: e.target.value.slice(0, 1000) }))}
              placeholder="Reduce manual logging burden. Be reminded about Apple Watch sync."
              rows={2}
              className="rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-muted-foreground">
            Emergency contact (encrypted at rest · admins only)
            <textarea
              value={draft.emergencyContact}
              onChange={(e) =>
                setDraft((d) => ({ ...d, emergencyContact: e.target.value.slice(0, 500) }))
              }
              placeholder="Oma Petra · +49 170 1234567 · reachable after 16:00"
              rows={2}
              className="rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={status === "saving"}
              className="inline-flex h-11 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
            >
              {draft.id ? "Save changes" : "Add caregiver"}
            </button>
            {draft.id ? (
              <button
                type="button"
                onClick={() => setDraft(EMPTY)}
                className="inline-flex h-11 items-center justify-center rounded-full border border-border bg-background px-5 text-sm font-semibold text-foreground transition-colors hover:bg-accent"
              >
                Cancel
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
