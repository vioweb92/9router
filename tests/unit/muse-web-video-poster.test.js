import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MuseWebExecutor } from "open-sse/executors/muse-web.js";
import * as dom from "open-sse/executors/muse-web/dom.js";

const POSTER = { tid: "hatch-chat-attachment-presentation-video", kind: "image", src: "blob:poster", w: 1, h: 1 };

// A thread whose finished video is only a poster until it is opened.
function posterPage({ loadsOnOpen = 1 } = {}) {
  let sent = false;
  let opens = 0;
  let open = false;
  const page = {
    keyboard: { press: vi.fn(async () => { open = false; }) },
    close: vi.fn(async () => {}),
    evaluate: vi.fn(async (script) => {
      if (script === dom.CHAT_STATE) {
        return { agentCount: sent ? 1 : 0, lastText: sent ? "done" : "", generating: false, approval: false, attachments: sent ? [POSTER] : [], tail: "" };
      }
      if (script === dom.CLICK_SEND) { sent = true; return "clicked"; }
      if (script === dom.INPUT_EMPTY) return true;
      if (script === dom.openVideoScript(0)) {
        if (open) return { open: true, src: opens >= loadsOnOpen ? "blob:clip" : "", w: 720, h: 1280 };
        open = true; opens += 1;
        return { open: false, clicked: true };
      }
      if (script === dom.fetchAsBase64Script("blob:clip")) return { ok: true, mime: "video/mp4", b64: "QUJD" };
      return { ok: true };
    }),
  };
  return page;
}

async function generate(page) {
  const executor = new MuseWebExecutor();
  executor._openThreadPage = async () => ({ page });
  const result = executor.generateMedia({ prompt: "a cat", kind: "video", credentials: {} });
  result.catch(() => {});
  await vi.advanceTimersByTimeAsync(120000);
  return result;
}

describe("muse-web video shown as a poster", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("opens the attachment and returns the clip, not the poster", async () => {
    const page = posterPage();
    await expect(generate(page)).resolves.toEqual([{ b64: "QUJD", mime: "video/mp4", width: 720, height: 1280 }]);
    expect(page.keyboard.press).not.toHaveBeenCalled();
  });

  it("closes and reopens a lightbox that never loads", async () => {
    const page = posterPage({ loadsOnOpen: 2 });
    await expect(generate(page)).resolves.toHaveLength(1);
    expect(page.keyboard.press).toHaveBeenCalledWith("Escape");
  });
});
