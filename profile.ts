import { connect } from "./cloud";
import { setup } from "./ai";
const el = (id: string) => document.getElementById(id)!;
const status = document.querySelector("[role=status]")!;
const form = document.querySelector("form")!;
const { profile = {}, resume } = await chrome.storage.local.get([
  "profile",
  "resume",
]);
let file = resume as { name: string; data: string } | undefined;
const values = profile as Record<string, string>;
const groups = {
  "Contact details": {
    first: "First name",
    last: "Last name",
    email: "Email",
    phone: "Phone",
    phoneType: "Phone device type",
    referral: "How did you hear about us?",
    code: "Calling code (+91)",
    linkedin: "LinkedIn URL",
    github: "GitHub URL",
    portfolio: "Portfolio URL",
  },
  "Current address": {
    country: "Country",
    state: "State / province",
    city: "City",
    zip: "Postal code",
    address: "Street address",
  },
  "Application preferences": {
    notice: "Notice period (days)",
    experience: "Total experience (years)",
    preferred: "Preferred location",
    relocate: "Willing to relocate (Yes / No)",
    available: "Available start date (YYYY-MM-DD)",
    tenth: "Class 10 percentage",
    twelfth: "Class 12 percentage",
    backlogs: "Active backlogs",
  },
  Education: {
    school: "College / university",
    degree: "Degree",
    major: "Field of study",
    grad: "Graduation year",
    enrolled: "First year attended",
    cgpa: "CGPA",
  },
  "Most recent experience": {
    company: "Employer",
    title: "Job title",
    location: "Work location",
    start: "Start date (YYYY-MM)",
    end: "End date (YYYY-MM)",
    current: "Currently employed here (Yes / No)",
    duties: "*Role description",
  },
  "Skills and projects": {
    skills: "*Technical skills",
    projects: "*Projects and outcomes",
    achievements: "*Achievements and leadership examples",
    bio: "*Tell us about yourself",
  },
};
function field(
  parent: HTMLElement,
  key: string,
  name: string,
  v = values[key] || "",
) {
  const label = document.createElement("label");
  label.className = name.startsWith("*") ? "wide" : "";
  label.textContent = name.replace(/^\*/, "");
  const input = document.createElement(label.className ? "textarea" : "input");
  input.name = key;
  input.value = v;
  label.append(input);
  parent.append(label);
}
for (const [title, group] of Object.entries(groups)) {
  const section = document.createElement("section");
  section.innerHTML = "<h2>" + title + '</h2><div class="grid"></div>';
  for (const [k, n] of Object.entries(group))
    field(section.querySelector("div")!, k, n);
  el("fields").append(section);
}
const ai = el("ai") as HTMLSelectElement;
const model = el("model") as HTMLInputElement;
ai.value = values.ai || "bundled";
model.value = values.model || "qwen2.5:3b";
const consent = el("consent") as HTMLInputElement;
const invite = el("invite") as HTMLInputElement;
let member = (
  (await chrome.storage.local.get("access")).access as
    { host: string } | undefined
)?.host;
consent.checked = !!member && values.ai === "gemini";
function account() {
  el("account").textContent = member
    ? "Connected to " + member
    : "Ask the group owner for an invite.";
  el("leave").hidden = !member;
}
account();
el("join").onclick = async () => {
  if (!consent.checked) {
    el("connection").textContent =
      "Read and accept the data sharing notice first.";
    return;
  }
  try {
    member = await connect(invite.value);
    invite.value = "";
    account();
    el("connection").textContent = "Connected. Save profile to enable Gemini.";
  } catch (error) {
    el("connection").textContent =
      error instanceof Error ? error.message : "Connection failed";
  }
};
el("leave").onclick = async () => {
  await chrome.storage.local.remove("access");
  member = undefined;
  consent.checked = false;
  ai.value = "bundled";
  account();
  toggle();
  const current = (await chrome.storage.local.get("profile")).profile as Record<
    string,
    string
  >;
  if (current)
    await chrome.storage.local.set({ profile: { ...current, ai: "bundled" } });
};
function toggle() {
  el("shared").hidden = ai.value !== "gemini";

  el("connect").hidden =
    ai.value === "gemini" || ai.value === "bundled" || ai.value === "off";
  el("ollama").hidden = ai.value !== "ollama";
  el("connection").textContent =
    ai.value === "bundled"
      ? "Included on this device. No setup needed."
      : ai.value === "chrome"
        ? "Chrome may download several GB on supported devices."
        : "";
}
ai.onchange = toggle;
toggle();
el("connect").onclick = async () => {
  el("connection").textContent = "Connecting…";
  try {
    el("connection").textContent =
      (await setup(ai.value, model.value.trim())) +
      ". Save profile to keep this choice.";
  } catch (e) {
    el("connection").textContent =
      e instanceof Error ? e.message : "Check your local model";
  }
};
function historyRow(kind: string, record: Record<string, string> = {}) {
  const box = document.createElement("fieldset");
  box.dataset.kind = kind;
  const legend = document.createElement("legend");
  legend.textContent = kind === "jobs" ? "Employer" : "School";
  box.append(legend);
  for (const [k, n] of Object.entries(
    kind === "jobs" ? groups["Most recent experience"] : groups.Education,
  )) {
    field(box, "extra-" + k, n, record[k] || "");
  }
  const remove = document.createElement("button");
  remove.type = "button";
  remove.textContent = "Remove";
  remove.onclick = () => box.remove();
  box.append(remove);
  el("history").append(box);
}
for (const kind of ["jobs", "schools"]) {
  for (const record of JSON.parse(values[kind] || "[]"))
    historyRow(kind, record);
  el(kind.slice(0, -1)).onclick = () => historyRow(kind);
}
function add(q = "", a = "") {
  const box = document.createElement("fieldset");
  field(box, "question", "Question", q);
  field(box, "answer", "*Your answer", a);
  const del = document.createElement("button");
  del.type = "button";
  del.textContent = "Delete answer";
  del.onclick = () => box.remove();
  box.append(del);
  el("answers").append(box);
}
for (const [q, a] of Object.entries(
  (await chrome.storage.local.get("answers")).answers || {},
))
  add(q, String(a));
el("add").onclick = () => add();
el("filename").textContent = file?.name || "No PDF saved";
el("remove").onclick = () => {
  file = undefined;
  (el("pdf") as HTMLInputElement).value = "";
  el("filename").textContent = "Save to confirm removal";
};
el("pdf").onchange = async () => {
  const pdf = (el("pdf") as HTMLInputElement).files?.[0];
  if (!pdf) return;
  if (pdf.size > 5 * 1024 ** 2 || pdf.type !== "application/pdf") {
    status.textContent = "Choose a PDF up to 5 MB";
    return;
  }
  const save = form.querySelector<HTMLButtonElement>(".primary")!;
  save.disabled = true;
  try {
    const reader = new FileReader();
    const data = await new Promise<string>((resolve, reject) => {
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(pdf);
    });
    file = { name: pdf.name, data };
    el("filename").textContent = pdf.name;
    const path = "./pdf.min.mjs";
    const lib = await import(path);
    lib.GlobalWorkerOptions.workerSrc = "./pdf.worker.min.mjs";
    const task = lib.getDocument({
      data: await pdf.arrayBuffer(),
      isEvalSupported: false,
    });
    const doc = await task.promise;
    let text = "";
    for (let i = 1; i <= Math.min(5, doc.numPages); i++) {
      const page = await doc.getPage(i);
      text +=
        (await page.getTextContent()).items
          .map((i: { str: string }) => i.str)
          .join(" ") + " ";
    }
    await task.destroy();
    for (const [key, re] of Object.entries({
      email: /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i,
      phone: /\+?\d[\d ()-]{8,16}\d/,
      github: /https?:\/\/(?:www\.)?github\.com\/[\w-]+/i,
      linkedin: /https?:\/\/(?:www\.)?linkedin\.com\/in\/[\w%-]+/i,
    })) {
      const input = form.elements.namedItem(key) as HTMLInputElement;
      input.value ||= text.match(re)?.[0] || "";
    }
    status.textContent = "Check contact details before saving";
  } catch (error) {
    console.error(error);
    status.textContent = "Could not extract text. Check PDF and fill manually.";
  } finally {
    save.disabled = false;
  }
};
form.oninput = () => (status.textContent = "Unsaved changes");
form.onsubmit = async (e) => {
  e.preventDefault();
  if (ai.value === "gemini" && (!member || !consent.checked)) {
    status.textContent = "Connect an invite and accept data sharing first.";
    return;
  }
  const data = new FormData(form),
    qs = data.getAll("question"),
    as = data.getAll("answer");
  for (const kind of ["jobs", "schools"]) {
    const records = Array.from(
      document.querySelectorAll('[data-kind="' + kind + '"]'),
      (box) =>
        Object.fromEntries(
          Array.from(
            box.querySelectorAll<HTMLInputElement>("input,textarea"),
            (i) => [i.name.slice(6), i.value.trim()],
          ),
        ),
    );
    data.set(kind, JSON.stringify(records));
  }
  for (const k of [...data.keys()]) if (k.startsWith("extra-")) data.delete(k);
  data.delete("question");
  data.delete("answer");
  const answers = Object.fromEntries(
    qs
      .map((q, i) => [String(q).trim(), String(as[i]).trim()])
      .filter(([q, a]) => q && a),
  );
  try {
    await chrome.storage.local.set({
      profile: Object.fromEntries(data),
      answers,
      resume: file || null,
    });
    status.textContent = "Saved on this device";
  } catch {
    status.textContent = "Save failed. Try a smaller PDF.";
  }
};
el("erase").onclick = async () => {
  if (
    confirm(
      "Delete all profile details, saved answers PDF and application tracker?",
    )
  ) {
    await chrome.storage.local.clear();
    location.reload();
  }
};
