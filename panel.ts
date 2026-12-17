import { draft } from "./ai";
import { nearest } from "./semantic";
import { identify } from "./tracker";
let active = new AbortController();
const intel = document.getElementById("intel")!;
const currentTab = async () =>
  (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
async function refresh() {
  await identify(await currentTab());
}
refresh();
chrome.tabs.onActivated?.addListener(() => {
  active.abort();
  results.replaceChildren();
  btn("applyAll").hidden = true;
  status.textContent = "";
  intel.textContent = "";
  refresh();
});
import { run, type Request, type Result } from "./engine";
const btn = (id: string) => document.getElementById(id) as HTMLButtonElement;
const status = document.querySelector("[role=status]")!;
const results = document.getElementById("results")!;
const load = () => chrome.storage.local.get(["profile", "answers", "resume"]);
async function summary() {
  const { profile, resume } = await load();
  document.getElementById("summary")!.textContent = profile
    ? [
        (profile as Record<string, string>).first || "My profile",
        resume ? "PDF ready" : "No PDF",
      ].join(" · ")
    : "Start with My profile to add your details.";
  btn("attach").hidden = !resume;
}
summary();
chrome.storage.onChanged.addListener(summary);
btn("profile").onclick = () => chrome.runtime.openOptionsPage();
async function execute(tabId: number, req: Request, documentId?: string) {
  const [result] = await chrome.scripting.executeScript({
    target: documentId ? { tabId, documentIds: [documentId] } : { tabId },
    func: run,
    args: [req],
  });
  return result;
}
function button(
  parent: HTMLElement,
  name: string,
  action: () => Promise<void>,
) {
  const b = document.createElement("button");
  b.textContent = name;
  parent.append(b);
  b.onclick = async () => {
    b.disabled = true;
    try {
      await action();
    } catch {
      status.textContent =
        "Could not complete that action. Check the page and try again.";
    } finally {
      b.disabled = false;
    }
  };
}
let actions: Array<() => Promise<boolean>> = [];
const applyAll = btn("applyAll");
applyAll.onclick = async () => {
  applyAll.disabled = true;
  const batch = actions.slice();
  try {
    let count = 0;
    for (const apply of batch) if (await apply()) count++;
    status.textContent =
      count + " answers inserted. Check selections and remaining fields.";
  } catch {
    status.textContent = "The form changed. Review it and scan again.";
  } finally {
    applyAll.disabled = false;
  }
};
let queue = Promise.resolve() as Promise<void | undefined>;
function show(
  r: Result,
  tab: number,
  doc: string,
  profile: Record<string, string>,
  answers: Record<string, string>,
  job: string,
  signal: AbortSignal,
) {
  const box = document.createElement("section"),
    title = document.createElement("div"),
    state = document.createElement("small");
  title.textContent = r.label;
  state.textContent = r.state.toUpperCase();
  if (["Filled", "Existing"].includes(r.state)) state.className = "ok";
  box.append(state, title);
  if (r.index >= 0)
    button(box, "Locate", async () => {
      await execute(
        tab,
        { mode: "focus", index: r.index, label: r.label },
        doc,
      );
    });
  if (r.editable) {
    const area = document.createElement("textarea");
    area.placeholder = "Write an answer";
    box.append(area);
    const sources: Record<string, string> = {
      "What city do you currently live in?": profile.city,
      "Where did you attend university?": profile.school,
      "When did you graduate?": profile.grad,
      "How many days is your notice period?": profile.notice,
      "Which programming languages and technologies do you know?":
        profile.skills,
      "What did you study at university?": profile.major,
      "Where would you prefer to work?": profile.preferred,
      "Describe a project you built": profile.projects,
      "Tell me about yourself": profile.bio,
      ...answers,
    };
    const suggest = async () => {
      if (signal.aborted || area.value || touched) return;
      state.textContent = "Searching saved answers…";
      try {
        const best = await nearest(r.label, sources);
        if (signal.aborted || area.value || touched) return;
        if (best && best.value.length <= (r.limit || 1200)) {
          area.value = best.value;
          state.textContent =
            "Similar question · " +
            Math.round(best.score * 100) +
            "% similarity · " +
            best.source;
          return;
        }
      } catch (e) {
        console.error(e);
        intel.textContent = "Semantic search failed. Reload the panel.";
      }
      if (signal.aborted || touched) return;
      if (
        profile.ai === "off" ||
        r.label.length < 10 ||
        /\b(salary|compensation|ctc|pay|age|expected|address|phone|email|date|yes or no)\b/i.test(
          r.label,
        )
      ) {
        state.textContent = "Review";
        return;
      }
      state.textContent = "Writing a local draft…";
      try {
        const value = await draft(
          profile,
          r.label,
          job,
          Math.min(1200, r.limit || 1200),
          signal,
        );
        if (signal.aborted || area.value || touched) return;
        area.value = value;
        state.textContent = value
          ? "AI draft · check facts"
          : "More details needed";
      } catch {
        state.textContent = "Writer unavailable · check My profile";
      }
    };
    let touched = false;
    area.oninput = () => {
      touched = true;
      state.textContent = "Edited";
    };
    queue = queue.then(() =>
      !touched && box.isConnected ? suggest() : undefined,
    );
    const apply = async () => {
      if (
        signal.aborted ||
        !box.isConnected ||
        !area.value.trim() ||
        (await currentTab()).id !== tab
      )
        return false;
      const response = await execute(
        tab,
        { mode: "apply", label: r.label, index: r.index, value: area.value },
        doc,
      );
      state.textContent = response.result?.[0]?.state || "Scan again";
      return ["Filled", "Check selection"].includes(state.textContent);
    };
    actions.push(apply);
    applyAll.hidden = false;
    button(box, "Use once", async () => {
      await apply();
    });
    button(box, "Save answer", async () => {
      if (!area.value.trim()) return;
      const { answers = {} } = await load();
      await chrome.storage.local.set({
        answers: { ...(answers as object), [r.label]: area.value.trim() },
      });
      state.textContent = "Saved for future matches";
    });
  }
  results.append(box);
}
async function start(mode: "fill" | "attach") {
  if (mode === "fill") {
    stop();
    active.abort();
    active = new AbortController();
    actions = [];
    applyAll.hidden = true;
    results.replaceChildren();
    queue = Promise.resolve();
  }
  btn("fill").disabled = btn("attach").disabled = true;
  status.textContent = "Checking fields…";
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    const { profile, answers = {}, resume } = await load();
    if (!profile) {
      await chrome.runtime.openOptionsPage();
      return;
    }
    if (
      !tab.id ||
      (!tab.url?.startsWith("https://") &&
        !tab.url?.startsWith("http://localhost"))
    )
      throw Error();
    await identify(tab);
    const { result, documentId } = await execute(
      tab.id,
      mode === "fill"
        ? ({ mode, profile, answers } as Request)
        : ({ mode, resume } as Request),
    );
    const rows: Result[] = result || [];
    if (mode === "attach") {
      status.textContent =
        rows.map((r) => r.state).join(" · ") ||
        "No file attached. Check the upload field.";
      return;
    }
    const job = rows[0]?.job || tab.title || "";
    if (mode === "fill") {
      intel.textContent =
        "MiniLM semantic search · " +
        ((profile as any).ai === "off"
          ? "Drafts off"
          : (profile as any).ai === "ollama"
            ? "Ollama"
            : "Chrome AI");
      watch(
        tab,
        rows.some((r) => r.index === -1),
      );
    }
    status.textContent = rows.length
      ? mode === "fill"
        ? rows.filter((r) => r.state === "Filled").length +
          " filled · " +
          rows.length +
          " fields checked"
        : "Check the upload on the page"
      : mode === "fill"
        ? "No supported fields found. Open the form directly."
        : "No matching résumé upload. Attach manually.";
    for (const row of rows.sort(
      (a, b) =>
        Number(["Filled", "Existing"].includes(a.state)) -
        Number(["Filled", "Existing"].includes(b.state)),
    ))
      show(
        row,
        tab.id,
        documentId!,
        profile as Record<string, string>,
        answers as Record<string, string>,
        job,
        active.signal,
      );
  } catch {
    status.textContent =
      "Open an HTTPS application and click the ApplyMate toolbar icon on that tab.";
  } finally {
    btn("fill").disabled = btn("attach").disabled = false;
  }
}
btn("fill").onclick = () => start("fill");
btn("attach").onclick = () => start("attach");

// Watch only an explicitly started application while its tab is active.
// The probe reads form structure, never credentials or verification codes.
const resumeWatch = document.getElementById("resumeWatch") as HTMLInputElement;
chrome.storage.local
  .get("resumeWatch")
  .then((s) => (resumeWatch.checked = s.resumeWatch !== false));
resumeWatch.onchange = () => {
  chrome.storage.local.set({ resumeWatch: resumeWatch.checked });
  if (!resumeWatch.checked) stop();
};
const follow = document.getElementById("continue") as HTMLInputElement;
const progress = document.getElementById("watch")!;
let timer: number | undefined;
let generation = 0;
function stop() {
  generation++;
  clearTimeout(timer);
  progress.textContent = "";
}
follow.onchange = () => {
  if (!follow.checked) stop();
  else start("fill");
};
chrome.tabs.onActivated?.addListener(stop);
function watch(tab: chrome.tabs.Tab, blocked: boolean) {
  stop();
  if (blocked ? !resumeWatch.checked : !follow.checked) return;
  const token = generation;
  const end = Date.now() + 10 * 60 * 1000;
  let previous = "",
    pending = "";
  progress.textContent = blocked
    ? "Waiting for sign-in or verification. Complete it in this tab."
    : "Watching for a new form step for 10 minutes.";
  async function tick() {
    if (generation !== token) return;
    try {
      const current = await currentTab();
      if (
        Date.now() > end ||
        current.id !== tab.id ||
        !current.url ||
        new URL(current.url).origin !== new URL(tab.url!).origin
      ) {
        stop();
        return;
      }
      const [probe] = await chrome.scripting.executeScript({
        target: { tabId: tab.id! },
        func: () => {
          const visible = (e: Element) =>
            e.getClientRects().length > 0 &&
            getComputedStyle(e).visibility !== "hidden";
          const auth = Array.from(
            document.querySelectorAll(
              'input[type=password],input[autocomplete=one-time-code],iframe[src*="recaptcha/api2/bframe"],iframe[src*="hcaptcha"][title*="challenge"],iframe[src*="challenges.cloudflare.com"]',
            ),
          ).some(visible);
          const fields = Array.from(
            document.querySelectorAll(
              "input:not([type=hidden]),textarea,select,[role=combobox],[role=radio]",
            ),
          ).filter(visible);
          return {
            auth,
            signature: fields.length
              ? JSON.stringify([
                  location.pathname,
                  document.querySelector("h1,h2")?.textContent,
                  fields.map((f) => [
                    f.getAttribute("name"),
                    f.getAttribute("aria-label"),
                    (f as HTMLInputElement).labels?.[0]?.textContent,
                  ]),
                ])
              : "",
          };
        },
        args: [],
      });
      if (token !== generation) return;
      const state = probe.result;
      if (state?.auth) {
        if (!resumeWatch.checked) {
          stop();
          return;
        }
        blocked = true;
        progress.textContent = "Waiting for verification in this tab.";
      } else if (state?.signature) {
        if (!previous && !blocked) previous = state.signature;
        if (
          (blocked || state.signature !== previous) &&
          state.signature === pending &&
          !btn("fill").disabled
        ) {
          stop();
          await start("fill");
          return;
        }
        pending = state.signature;
      }
    } catch {
      stop();
      progress.textContent = "Click the extension icon again after sign-in.";
      return;
    }
    if (token === generation) timer = window.setTimeout(tick, 1200);
  }
  void tick();
}
