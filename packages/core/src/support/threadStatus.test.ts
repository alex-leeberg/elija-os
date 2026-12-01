import { describe, expect, it } from "vitest";

import {
  statusAfterInboundMessage,
  statusAfterManualChange,
  statusAfterOutboundReply,
  threadScope,
} from "./threadStatus";

describe("support thread status", () => {
  it("hands the ball to the visitor after a reply", () => {
    expect(statusAfterOutboundReply("open")).toBe("pending");
    expect(statusAfterOutboundReply("closed")).toBe("pending");
  });

  it("re-opens on any inbound message, even a closed thread", () => {
    expect(statusAfterInboundMessage("closed")).toBe("open");
    expect(statusAfterInboundMessage("pending")).toBe("open");
  });

  it("forces closed+spam when marking spam", () => {
    expect(statusAfterManualChange({ current: "open", requested: "open", markSpam: true })).toEqual({
      status: "closed",
      isSpam: true,
    });
  });

  it("returns un-spammed threads to the working queue", () => {
    expect(
      statusAfterManualChange({ current: "closed", requested: "closed", unmarkSpam: true }),
    ).toEqual({ status: "open", isSpam: false });
  });

  it("passes plain requests through", () => {
    expect(statusAfterManualChange({ current: "open", requested: "closed" })).toEqual({
      status: "closed",
    });
  });

  it("maps threads to inbox tabs", () => {
    expect(threadScope({ status: "open", isSpam: false })).toBe("inbox");
    expect(threadScope({ status: "pending", isSpam: false })).toBe("inbox");
    expect(threadScope({ status: "closed", isSpam: false })).toBe("closed");
    expect(threadScope({ status: "open", isSpam: true })).toBe("spam");
  });
});
