import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  createFamilyMedicationType,
  listFamilyMedicationTypes,
} from "./medicationTypes.server";

const ListSchema = z.object({ accessToken: z.string().min(1) });

export const listFamilyMedicationTypesFn = createServerFn({ method: "POST" })
  .inputValidator((d) => ListSchema.parse(d))
  .handler(async ({ data }) => listFamilyMedicationTypes(data.accessToken));

const CreateSchema = z.object({
  accessToken: z.string().min(1),
  label: z.string().trim().min(1).max(80),
  unit: z.string().trim().max(20).nullable().optional(),
  iconName: z.string().trim().max(60).nullable().optional(),
  defaultDoseText: z.string().trim().max(40).nullable().optional(),
});

export const createFamilyMedicationTypeFn = createServerFn({ method: "POST" })
  .inputValidator((d) => CreateSchema.parse(d))
  .handler(async ({ data }) =>
    createFamilyMedicationType(data.accessToken, {
      label: data.label,
      unit: data.unit ?? null,
      iconName: data.iconName ?? null,
      defaultDoseText: data.defaultDoseText ?? null,
    }),
  );
