import { describe, it, expect, vi } from "vitest";
import { consumeEvents } from "./streamEvents";

function response(chunks) {
  const encoder = new TextEncoder();
  return { body: new ReadableStream({ start(controller) {
    for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
    controller.close();
  } }) };
}

describe("SSE event processing", () => {
  it("handles split chunks and a final line without newline", async () => {
    const callback = vi.fn();
    await consumeEvents(response(['data: {"type":"pro', 'gress"}\n\ndata: {"type":"done"}']), callback);
    expect(callback.mock.calls.map(([e]) => e.type)).toEqual(["progress", "done"]);
  });
  it("reports premature EOF", async () => {
    await expect(consumeEvents(response(['data: {"type":"progress"}\n']), () => {})).rejects.toThrow("interrupted");
  });
  it("propagates callback failures instead of silently dropping them", async () => {
    await expect(consumeEvents(response(['data: {"type":"done"}\n']), () => { throw new Error("UI failure"); })).rejects.toThrow("UI failure");
  });
});
