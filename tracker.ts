type Entry = { key: string; title: string; date: string; status: string };
const history = async () =>
  ((await chrome.storage.local.get("applications")).applications ||
    []) as Entry[];
const list = document.getElementById("list")!;
const notice = document.getElementById("duplicate")!;
const track = document.getElementById("track") as HTMLButtonElement;
let current: Entry | undefined;
export async function identify(tab: chrome.tabs.Tab) {
  current = undefined;
  if (tab.url && /^https:|^http:\/\/localhost/.test(tab.url)) {
    const url = new URL(tab.url);
    const id = ["gh_jid", "jobId", "jobid", "requisitionId", "id"]
      .map((k) => url.searchParams.get(k))
      .filter(Boolean)
      .join("-");
    const key = Array.from(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(url.origin + url.pathname + id),
        ),
      ),
      (n) => n.toString(16).padStart(2, "0"),
    ).join("");
    current = {
      key,
      title: tab.title || url.hostname,
      date: new Date().toLocaleDateString(),
      status: "Draft",
    };
  }
  await render();
}
async function render() {
  const items = await history();
  list.replaceChildren();
  const prior = items.find((i) => i.key === current?.key);
  track.disabled = !current || !!prior;
  notice.textContent = prior
    ? "Already tracked · " + prior.status + " · " + prior.date
    : "";
  document.getElementById("count")!.textContent = String(items.length);
  for (const item of items) {
    const box = document.createElement("fieldset");
    const title = document.createElement("strong");
    title.textContent = item.title;
    const select = document.createElement("select");
    for (const name of [
      "Draft",
      "Applied",
      "Interview",
      "Offer",
      "Rejected",
      "Withdrawn",
    ])
      select.add(new Option(name, name, false, item.status === name));
    select.onchange = async () => {
      await chrome.storage.local.set({
        applications: (await history()).map((i) =>
          i.key === item.key ? { ...i, status: select.value } : i,
        ),
      });
      await render();
    };
    const del = document.createElement("button");
    del.textContent = "Remove";
    del.onclick = async () => {
      await chrome.storage.local.set({
        applications: (await history()).filter((i) => i.key !== item.key),
      });
      await render();
    };
    box.append(title, document.createElement("br"), item.date, select, del);
    list.append(box);
  }
}
track.onclick = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await identify(tab);
  const items = await history();
  if (!current || items.some((i) => i.key === current?.key)) return;
  await chrome.storage.local.set({ applications: [current, ...items] });
  await render();
};
