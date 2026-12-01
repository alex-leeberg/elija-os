import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const Token = z.object({ accessToken: z.string().min(1) });
const Tag = z.string().min(2).max(60);
const Intensity = z.number().int().min(1).max(5);
const Slug = z.string().min(1).max(60).regex(/^[a-z0-9][a-z0-9-]*$/);

export const listSpecialInterestsFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.parse(data))
  .handler(async ({ data }) => {
    const { listSpecialInterests } = await import("./specialInterests.server");
    return listSpecialInterests(data.accessToken);
  });

export const createSpecialInterestFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.extend({ tag: Tag, intensity: Intensity.optional() }).parse(data))
  .handler(async ({ data }) => {
    const { createSpecialInterest } = await import("./specialInterests.server");
    return createSpecialInterest(data.accessToken, { tag: data.tag, intensity: data.intensity });
  });

export const updateSpecialInterestFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({
      id: z.string().uuid().optional(),
      slug: Slug.optional(),
      tag: Tag.optional(),
      intensity: Intensity.optional(),
      faded: z.boolean().optional(),
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const { updateSpecialInterest } = await import("./specialInterests.server");
    return updateSpecialInterest(data.accessToken, {
      id: data.id,
      slug: data.slug,
      tag: data.tag,
      intensity: data.intensity,
      faded: data.faded,
    });
  });

export const deleteSpecialInterestFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({ id: z.string().uuid().optional(), slug: Slug.optional() }).parse(data),
  )
  .handler(async ({ data }) => {
    const { deleteSpecialInterest } = await import("./specialInterests.server");
    return deleteSpecialInterest(data.accessToken, { id: data.id, slug: data.slug });
  });
