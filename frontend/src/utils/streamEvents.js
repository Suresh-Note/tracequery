// Parse the server's newline-delimited SSE data events without swallowing UI errors.
export async function consumeEvents(response, onEvent) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let terminal = false;
  const dispatch = (line) => {
    if (!line.startsWith("data:")) return;
    const event = JSON.parse(line.slice(5));
    if (event.type === "done" || event.type === "error") terminal = true;
    onEvent(event);
  };
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) dispatch(line);
    }
    buffer += decoder.decode();
    if (buffer.trim()) dispatch(buffer);
    if (!terminal) throw new Error("The response was interrupted. Please retry.");
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
