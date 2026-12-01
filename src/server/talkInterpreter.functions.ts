import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const Token = z.object({ accessToken: z.string().min(1) });

export const getTalkInterpreterFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.parse(data))
  .handler(async ({ data }) => {
    const { getTalkInterpreterState } = await import("./talkInterpreter.server");
    return getTalkInterpreterState(data.accessToken);
  });

export const setTalkInterpreterEnabledFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.extend({ enabled: z.boolean() }).parse(data))
  .handler(async ({ data }) => {
    const { setTalkInterpreterEnabled } = await import("./talkInterpreter.server");
    return setTalkInterpreterEnabled(data.accessToken, { enabled: data.enabled });
  });
