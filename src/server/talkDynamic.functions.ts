import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const Token = z.object({ accessToken: z.string().min(1) });

export const getTalkDynamicTilesFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.parse(data))
  .handler(async ({ data }) => {
    const { getTalkDynamicTiles } = await import("./talkDynamic.server");
    // Full list: the board applies hide/order itself, so Pro mode can show
    // (and re-show) hidden tiles instead of losing them on the server.
    return getTalkDynamicTiles(data.accessToken, { applyPrefs: false });
  });

export const logTalkFoodTapFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({ tagKey: z.string().min(1).max(80) }).parse(data),
  )
  .handler(async ({ data }) => {
    const { logTalkFoodTap } = await import("./talkDynamic.server");
    return logTalkFoodTap(data.accessToken, { tagKey: data.tagKey });
  });
