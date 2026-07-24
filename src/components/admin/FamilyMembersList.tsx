import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { AlertTriangle, Loader2, ShieldCheck, Upload } from "lucide-react";

import { AsyncButton } from "@/components/ui/async-button";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TextDrawerField } from "@/components/ui/text-drawer-field";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";

import { supabase } from "@/integrations/supabase/client";
import {
  listFamilyMembersFn,
  upsertFamilyMemberFn,
  setMyAvatarFn,
} from "@/server/familyMembers.functions";
import {
  createFamilyInvite,
  revokeFamilyInvite,
} from "@/server/adminSettings.functions";
import { deleteCaregiverProfileFn } from "@/server/caregiverProfiles.functions";
import { sendParentPhoneVerificationFn } from "@/server/parentPhoneVerify.functions";

type Member = Awaited<ReturnType<typeof listFamilyMembersFn>>["members"][number];

export function familyMemberInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "?";
}

export function MemberAvatar({ member, size = 36 }: { member: Pick<Member, "displayName" | "avatarUrl">; size?: number }) {
  return (
    <Avatar style={{ width: size, height: size }}>
      {member.avatarUrl ? <AvatarImage src={member.avatarUrl} alt={member.displayName} /> : null}
      <AvatarFallback className="text-xs font-semibold">
        {familyMemberInitials(member.displayName)}
      </AvatarFallback>
    </Avatar>
  );
}

type Props = {
  getAccessToken: () => Promise<string>;
  isSuperAdmin: boolean;
  currentUserId: string | null;
};

export function FamilyMembersList({ getAccessToken, isSuperAdmin, currentUserId }: Props) {
  const { t } = useTranslation(["settings", "common"]);
  const list = useServerFn(listFamilyMembersFn);
  const upsert = useServerFn(upsertFamilyMemberFn);
  const addInvite = useServerFn(createFamilyInvite);
  const removeInvite = useServerFn(revokeFamilyInvite);
  const removeCaregiver = useServerFn(deleteCaregiverProfileFn);
  const setAvatar = useServerFn(setMyAvatarFn);

  const [members, setMembers] = useState<Member[]>([]);
  const [status, setStatus] = useState<"loading" | "idle" | "saving" | "error">("loading");
  const [editing, setEditing] = useState<Member | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"caregiver" | "admin">("caregiver");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingFor, setUploadingFor] = useState<string | null>(null);

  async function refresh() {
    try {
      const token = await getAccessToken();
      const r = await list({ data: { accessToken: token } });
      setMembers(r.members);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleAvatarUpload(file: File) {
    if (!currentUserId) return;
    setUploadingFor(currentUserId);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "png";
      const path = `${currentUserId}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("avatars")
        .upload(path, file, { upsert: true, contentType: file.type });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from("avatars").getPublicUrl(path);
      const token = await getAccessToken();
      await setAvatar({ data: { accessToken: token, avatarUrl: pub.publicUrl } });
      await refresh();
    } catch (err) {
      console.error("[avatar-upload]", err);
    } finally {
      setUploadingFor(null);
    }
  }

  async function handleAddInvite() {
    if (!inviteEmail.trim()) return;
    setStatus("saving");
    try {
      const token = await getAccessToken();
      await addInvite({ data: { accessToken: token, email: inviteEmail, role: inviteRole } });
      setInviteEmail("");
      setInviteRole("caregiver");
      await refresh();
    } catch {
      setStatus("error");
    }
  }

  async function handleRemove(inviteId: string) {
    setStatus("saving");
    try {
      const token = await getAccessToken();
      await removeInvite({ data: { accessToken: token, inviteId } });
      await refresh();
    } catch {
      setStatus("error");
    }
  }

  async function handleRemoveCaregiver(caregiverProfileId: string, name: string) {
    if (!confirm(t("settings:family.confirmRemoveSms", { name }))) return;
    setStatus("saving");
    try {
      const token = await getAccessToken();
      await removeCaregiver({ data: { accessToken: token, id: caregiverProfileId } });
      await refresh();
    } catch {
      setStatus("error");
    }
  }

  async function handleSaveEdit(patch: Partial<Member>) {
    if (!editing) return;
    setStatus("saving");
    try {
      const token = await getAccessToken();
      await upsert({
        data: {
          accessToken: token,
          inviteId: editing.inviteId,
          caregiverProfileId: editing.caregiverProfileId,
          displayName: patch.displayName ?? editing.displayName,
          role: (patch.role ?? editing.role) as "admin" | "caregiver",
          preferredChannel: (patch.preferredChannel ?? editing.preferredChannel ?? "either") as
            | "web"
            | "sms"
            | "either",
          preferredLanguage: (patch.preferredLanguage ?? editing.preferredLanguage ?? "de") as "de" | "en",
          commStyle: patch.commStyle ?? editing.commStyle ?? null,
          goals: patch.goals ?? editing.goals ?? null,
          responsibilities: patch.responsibilities ?? editing.responsibilities ?? [],
          quietHoursStart: patch.quietHoursStart ?? editing.quietHoursStart ?? null,
          quietHoursEnd: patch.quietHoursEnd ?? editing.quietHoursEnd ?? null,
          phoneNumber: patch.phoneNumber !== undefined ? patch.phoneNumber : editing.phoneNumber ?? null,
          relationshipToChild:
            patch.relationshipToChild !== undefined
              ? patch.relationshipToChild
              : editing.relationshipToChild ?? null,
        },
      });
      setEditing(null);
      await refresh();
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="rounded-3xl border border-border bg-card p-6 text-card-foreground">
      <h3 className="text-xl font-semibold tracking-normal">{t("settings:family.title")}</h3>
      <p className="mt-2 text-sm text-muted-foreground">
        {t("settings:family.description")}
      </p>

      {status === "loading" ? (
        <p className="mt-4 text-sm text-muted-foreground">{t("common:loading")}</p>
      ) : (
        <ul className="mt-5 space-y-3">
          {members.map((m) => (
            <li
              key={m.key}
              className="flex flex-col gap-3 rounded-2xl border border-border bg-background p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="relative">
                  <MemberAvatar member={m} size={44} />
                  {m.isSelf ? (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      title={t("settings:family.changeAvatar")}
                      className="absolute -bottom-1 -right-1 inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground shadow"
                    >
                      {uploadingFor === m.userId ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Upload className="h-3 w-3" />
                      )}
                    </button>
                  ) : null}
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    {m.displayName}
                    {m.isSelf ? <span className="ml-2 text-[10px] uppercase text-muted-foreground">{t("settings:family.you")}</span> : null}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {m.email ?? t("settings:family.smsContact")} · {m.role === "admin" ? t("settings:family.roleAdmin") : t("settings:family.roleCaregiver")}
                    {m.inviteStatus && m.inviteStatus !== "active" ? ` · ${m.inviteStatus}` : ""}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {isSuperAdmin ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setEditing(m)}
                    className="rounded-full"
                  >
                    {t("settings:family.edit")}
                  </Button>
                ) : null}
                {isSuperAdmin && m.inviteId && !m.isRootAdmin && !m.isSelf ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleRemove(m.inviteId!)}
                    className="rounded-full text-muted-foreground"
                  >
                    {t("settings:family.remove")}
                  </Button>
                ) : null}
                {isSuperAdmin && !m.inviteId && m.caregiverProfileId ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      handleRemoveCaregiver(m.caregiverProfileId!, m.displayName)
                    }
                    className="rounded-full text-destructive"
                  >
                    {t("settings:family.remove")}
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
          {members.length === 0 ? (
            <li className="rounded-2xl bg-muted/40 p-4 text-sm text-muted-foreground">
              {t("settings:family.noMembers")}
            </li>
          ) : null}
        </ul>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleAvatarUpload(f);
          e.target.value = "";
        }}
      />

      {isSuperAdmin ? (
        <div className="mt-6 grid gap-3 sm:grid-cols-[1fr_180px_auto]">
          <Input
            type="email"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder={t("settings:family.invitePlaceholder")}
          />
          <Select value={inviteRole} onValueChange={(v) => setInviteRole(v as "caregiver" | "admin")}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="caregiver">{t("settings:family.roleCaregiver")}</SelectItem>
              <SelectItem value="admin">{t("settings:family.roleAdmin")}</SelectItem>
            </SelectContent>
          </Select>
          <Button type="button" onClick={handleAddInvite} disabled={status === "saving"}>
            {t("settings:family.invite")}
          </Button>
        </div>
      ) : null}

      <FamilyMemberDrawer
        member={editing}
        onClose={() => setEditing(null)}
        onSave={handleSaveEdit}
        onRefresh={refresh}
        saving={status === "saving"}
      />
    </div>
  );
}

function FamilyMemberDrawer({
  member,
  onClose,
  onSave,
  onRefresh,
  saving,
}: {
  member: Member | null;
  onClose: () => void;
  onSave: (patch: Partial<Member>) => void;
  onRefresh: () => Promise<void>;
  saving: boolean;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const [draft, setDraft] = useState<Partial<Member>>({});
  useEffect(() => {
    setDraft(member ?? {});
  }, [member]);

  if (!member) return null;
  const v = { ...member, ...draft } as Member;

  return (
    <Sheet open={!!member} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{member.displayName}</SheetTitle>
          <SheetDescription>
            {t("settings:family.drawer.description")}
          </SheetDescription>
        </SheetHeader>

        <div className="mt-5 space-y-4">
          <div>
            <Label htmlFor="fm-name">{t("settings:family.drawer.displayName")}</Label>
            <Input
              id="fm-name"
              value={v.displayName}
              onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="fm-rel">{t("settings:family.drawer.relationship")}</Label>
            <Input
              id="fm-rel"
              value={v.relationshipToChild ?? ""}
              onChange={(e) =>
                setDraft({ ...draft, relationshipToChild: e.target.value || null })
              }
              placeholder={t("settings:family.drawer.relationshipPlaceholder")}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{t("settings:family.drawer.role")}</Label>
              <Select
                value={v.role}
                onValueChange={(val) => setDraft({ ...draft, role: val as "admin" | "caregiver" })}
                disabled={member.isRootAdmin}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="caregiver">{t("settings:family.roleCaregiver")}</SelectItem>
                  <SelectItem value="admin">{t("settings:family.roleAdmin")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("settings:family.drawer.channel")}</Label>
              <Select
                value={v.preferredChannel ?? "either"}
                onValueChange={(val) =>
                  setDraft({ ...draft, preferredChannel: val as "web" | "sms" | "either" })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="either">{t("settings:family.drawer.channelEither")}</SelectItem>
                  <SelectItem value="web">{t("settings:family.drawer.channelWeb")}</SelectItem>
                  <SelectItem value="sms">{t("settings:family.drawer.channelSms")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2">
              <Label htmlFor="fm-phone">{t("settings:family.drawer.phone")}</Label>
              <Input
                id="fm-phone"
                type="tel"
                value={v.phoneNumber ?? ""}
                onChange={(e) => setDraft({ ...draft, phoneNumber: e.target.value || null })}
                placeholder="+491701234567"
              />
              <PhoneVerifyBlock
                member={member}
                draftPhone={draft.phoneNumber !== undefined ? draft.phoneNumber : member.phoneNumber}
                onRefresh={onRefresh}
              />
            </div>
            <div>
              <Label>{t("settings:family.drawer.language")}</Label>
              <Select
                value={v.preferredLanguage ?? "de"}
                onValueChange={(val) =>
                  setDraft({ ...draft, preferredLanguage: val as "de" | "en" })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="de">Deutsch</SelectItem>
                  <SelectItem value="en">English</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>{t("settings:family.drawer.quietStart")}</Label>
                <Input
                  type="time"
                  value={v.quietHoursStart?.slice(0, 5) ?? ""}
                  onChange={(e) => setDraft({ ...draft, quietHoursStart: e.target.value || null })}
                />
              </div>
              <div>
                <Label>{t("settings:family.drawer.quietEnd")}</Label>
                <Input
                  type="time"
                  value={v.quietHoursEnd?.slice(0, 5) ?? ""}
                  onChange={(e) => setDraft({ ...draft, quietHoursEnd: e.target.value || null })}
                />
              </div>
            </div>
          </div>

          <div>
            <Label htmlFor="fm-comm">{t("settings:family.drawer.commStyle")}</Label>
            <TextDrawerField
              value={v.commStyle ?? ""}
              onChange={(next) => setDraft({ ...draft, commStyle: next })}
              placeholder={t("settings:family.drawer.commPlaceholder")}
              title={t("settings:family.drawer.commStyle")}
              maxLength={2000}
            />
          </div>

          <div>
            <Label htmlFor="fm-goals">{t("settings:family.drawer.goals")}</Label>
            <TextDrawerField
              value={v.goals ?? ""}
              onChange={(next) => setDraft({ ...draft, goals: next })}
              placeholder={t("settings:family.drawer.goalsPlaceholder")}
              title={t("settings:family.drawer.goals")}
              maxLength={2000}
            />
          </div>

          <div>
            <Label htmlFor="fm-resp">{t("settings:family.drawer.responsibilities")}</Label>
            <Input
              id="fm-resp"
              value={(v.responsibilities ?? []).join(", ")}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  responsibilities: e.target.value
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              {t("common:cancel")}
            </Button>
            <Button type="button" onClick={() => onSave(draft)} disabled={saving}>
              {saving ? t("common:saving") : t("common:save")}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function PhoneVerifyBlock({
  member,
  draftPhone,
  onRefresh,
}: {
  member: Member;
  draftPhone: string | null | undefined;
  onRefresh: () => Promise<void>;
}) {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const sendCode = useServerFn(sendParentPhoneVerificationFn);
  const [hint, setHint] = useState<string | null>(null);
  const [sentAt, setSentAt] = useState<number | null>(null);

  // Saved truth (post-save). Editing the input does not affect these.
  const savedPhone = member.phoneNumber ?? null;
  const linkId = member.linkedPhoneId;
  const verifiedAt = member.phoneVerifiedAt ?? null;

  // Dirty: typed value differs from saved value → user must Save first.
  const dirty = (draftPhone ?? null) !== savedPhone;

  // State A — nothing saved yet, OR draft is dirty.
  if (!savedPhone || !linkId || dirty) {
    if (!draftPhone) return null;
    return (
      <p className="mt-2 text-xs text-muted-foreground">
        {t("settings:family.drawer.phoneVerify.saveFirst")}
      </p>
    );
  }

  // State C — verified.
  if (verifiedAt) {
    const formatted = new Date(verifiedAt).toLocaleDateString(i18n.language, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
    return (
      <div className="mt-2 flex items-center gap-2 rounded-md bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-400">
        <ShieldCheck className="h-4 w-4" />
        <span>{t("settings:family.drawer.phoneVerify.verifiedAt", { date: formatted })}</span>
      </div>
    );
  }

  // State B — saved but unverified.
  return (
    <div className="mt-2 space-y-2 rounded-md border border-amber-500/30 bg-amber-500/5 p-3">
      <div className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-400">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{t("settings:family.drawer.phoneVerify.unverified")}</span>
      </div>
      <p className="text-[11px] text-muted-foreground">
        {t("settings:family.drawer.phoneVerify.rationale")}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <AsyncButton
          type="button"
          size="sm"
          variant="secondary"
          loadingText={t("settings:family.drawer.phoneVerify.sending")}
          onClick={async () => {
            let r: Awaited<ReturnType<typeof sendCode>> | null = null;
            try {
              r = await sendCode({ data: { linkId } });
            } catch (err) {
              console.error("[phoneVerify] sendCode threw", err);
              setHint(t("settings:family.drawer.phoneVerify.sendFailed"));
              return;
            }
            if (!r?.ok) {
              if (r?.error === "cooldown") {
                setHint(
                  t("settings:family.drawer.phoneVerify.cooldown", {
                    seconds: r.cooldownSecondsRemaining ?? 60,
                  }),
                );
              } else if (r?.error === "already-verified") {
                setHint(t("settings:family.drawer.phoneVerify.alreadyVerified"));
                await onRefresh();
              } else if (r?.error === "phone-link-not-found") {
                setHint(t("settings:family.drawer.phoneVerify.notFound"));
              } else if (r?.error === "forbidden") {
                setHint(t("settings:family.drawer.phoneVerify.forbidden"));
              } else {
                setHint(t("settings:family.drawer.phoneVerify.sendFailed"));
              }
              return;
            }
            setSentAt(Date.now());
            setHint(t("settings:family.drawer.phoneVerify.sentHint"));
          }}
        >
          {t("settings:family.drawer.phoneVerify.sendCode")}
        </AsyncButton>
        {sentAt ? (
          <AsyncButton
            type="button"
            size="sm"
            variant="ghost"
            onClick={async () => {
              await onRefresh();
            }}
          >
            {t("settings:family.drawer.phoneVerify.checkStatus")}
          </AsyncButton>
        ) : null}
      </div>
      {hint ? <p className="text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
