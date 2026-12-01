import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  getEnergyLedgerState,
  setConceptDemandLevel,
  setConceptEnergyModelV2,
  setConceptTwoAxis,
  setConceptEnergyDelta,
  setEnergyManualLevel,
  setEnergyStartLevel,
  setEnergyVitalsExpanded,
  setItemEnergyDelta,
  setItemEnergyModelV2,
  undoTalkEnergyBooking,
} from "./energyLedger.server";

const Token = z.object({ accessToken: z.string().min(1) });
const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Delta = z.number().int().min(-40).max(40).nullable();

export const getEnergyLedgerStateFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.extend({ planDate: IsoDate }).parse(data))
  .handler(async ({ data }) => getEnergyLedgerState(data.accessToken, data.planDate));

export const setEnergyManualLevelFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({ planDate: IsoDate, level: z.number().int().min(0).max(100).nullable() }).parse(
      data,
    ),
  )
  .handler(async ({ data }) => setEnergyManualLevel(data.accessToken, data.planDate, data.level));

export const setEnergyStartLevelFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({ planDate: IsoDate, level: z.number().int().min(0).max(100).nullable() }).parse(
      data,
    ),
  )
  .handler(async ({ data }) => setEnergyStartLevel(data.accessToken, data.planDate, data.level));

export const setItemEnergyDeltaFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.extend({ itemId: z.string().uuid(), delta: Delta }).parse(data))
  .handler(async ({ data }) => setItemEnergyDelta(data.accessToken, data.itemId, data.delta));

export const setItemEnergyModelV2Fn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({
      itemId: z.string().uuid(),
      startFeel: z.enum(["loves", "easy", "nudge", "resists", "meltdown"]),
      afterBattery: z.enum(["charged", "recovered", "same", "tired", "empty"]),
      afterglowOverride: z.enum(["none", "may", "often"]).nullable(),
    }).parse(data),
  )
  .handler(async ({ data }) =>
    setItemEnergyModelV2(data.accessToken, data.itemId, {
      startFeel: data.startFeel,
      afterBattery: data.afterBattery,
      afterglowOverride: data.afterglowOverride,
    }),
  );

export const setConceptEnergyDeltaFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({ conceptId: z.string().uuid(), delta: Delta }).parse(data),
  )
  .handler(async ({ data }) => setConceptEnergyDelta(data.accessToken, data.conceptId, data.delta));

export const setEnergyVitalsExpandedFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.extend({ expanded: z.boolean() }).parse(data))
  .handler(async ({ data }) => setEnergyVitalsExpanded(data.accessToken, data.expanded));

export const undoTalkEnergyBookingFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.extend({ notificationId: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => undoTalkEnergyBooking(data.accessToken, data.notificationId));

export const setConceptDemandLevelFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({
      conceptId: z.string().min(1).max(200),
      demand: z.enum(["regulates", "carries", "demands", "demandsHigh", "floods"]),
    }).parse(data),
  )
  .handler(async ({ data }) => setConceptDemandLevel(data.accessToken, data.conceptId, data.demand));

export const setConceptEnergyModelV2Fn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({
      conceptId: z.string().min(1).max(200),
      step: z.enum(["charge2", "charge1", "neutral", "drain1", "drain2"]),
      afterglowTendency: z.enum(["none", "may", "often"]),
    }).parse(data),
  )
  .handler(async ({ data }) =>
    setConceptEnergyModelV2(data.accessToken, data.conceptId, data.step, data.afterglowTendency),
  );

export const setConceptTwoAxisFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({
      conceptId: z.string().min(1).max(200),
      startFeel: z.enum(["loves", "easy", "nudge", "resists", "meltdown"]),
      afterBattery: z.enum(["charged", "recovered", "same", "tired", "empty"]),
      afterglowOverride: z.enum(["none", "may", "often"]).nullable(),
      allFamilies: z.boolean().optional(),
    }).parse(data),
  )
  .handler(async ({ data }) =>
    setConceptTwoAxis(data.accessToken, data.conceptId, {
      startFeel: data.startFeel,
      afterBattery: data.afterBattery,
      afterglowOverride: data.afterglowOverride,
      allFamilies: data.allFamilies,
    }),
  );
