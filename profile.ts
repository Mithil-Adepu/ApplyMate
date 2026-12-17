export {};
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
  Education: {
    school: "College / university",
    degree: "Degree",
    major: "Field of study",
    grad: "Graduation year",
    cgpa: "CGPA",
  },
  "Most recent experience": {
    company: "Employer",
    title: "Job title",
    location: "Work location",
    start: "Start date (YYYY-MM)",
    end: "End date (YYYY-MM)",
    duties: "*Role description",
  },
  "Skills and projects": {
    skills: "*Technical skills",
    projects: "*Projects and outcomes",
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
  const data = new FormData(form),
    qs = data.getAll("question"),
    as = data.getAll("answer");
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
  if (confirm("Delete all profile details, saved answers and PDF?")) {
    await chrome.storage.local.clear();
    location.reload();
  }
};
