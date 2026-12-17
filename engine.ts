export type Result = {
  label: string;
  state: string;
  index: number;
  editable?: boolean;
  limit?: number;
  job?: string;
  source?: string;
};
export type Request = {
  mode: "fill" | "attach" | "focus" | "apply";
  profile?: Record<string, string>;
  answers?: Record<string, string>;
  resume?: { name: string; data: string };
  index?: number;
  label?: string;
  value?: string;
};
// This function runs in Chrome's isolated world. Keep all helpers inside it.
export async function run(req: Request): Promise<Result[]> {
  const norm = (s: string) =>
    s
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  const visible = (e: HTMLElement) =>
    !!e.getClientRects().length &&
    getComputedStyle(e).visibility === "visible" &&
    !e.closest("[inert],[aria-hidden=true],[hidden]");
  const safeChoice = (e: HTMLElement) =>
    !e.closest(
      "a,button:not([type=button]),input[type=submit],[aria-disabled=true],:disabled",
    );
  const query = (root: ParentNode, s: string) =>
    Array.from(root.querySelectorAll<HTMLElement>(s));
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const results: Result[] = [];
  const p = req.profile || {};
  const job = [
    document.title,
    document.querySelector<HTMLElement>(
      '[data-automation-id="jobPostingDescription"],#job-description,.job-description,[data-testid="jobDescription"],.posting-page .section-wrapper,.job__description',
    )?.innerText,
  ]
    .filter(Boolean)
    .join(" ")
    .slice(0, 2500);
  const records: Record<string, string>[] = [p, ...JSON.parse(p.jobs || "[]")];
  if (records.length > 1 && !p.company && !p.title) records.shift();
  const education: Record<string, string>[] = [
    p,
    ...JSON.parse(p.schools || "[]"),
  ];
  if (education.length > 1 && !p.school) education.shift();
  const jobs = new Set([
    "title",
    "company",
    "location",
    "duties",
    "start",
    "end",
  ]);
  const schools = new Set(["school", "degree", "major", "grad", "cgpa"]);
  const rules: Record<string, string> = {
    referral: "how did you hear about us",
    phoneType: "phone device type",
    notice:
      "notice period in days|notice period days|how many days is your notice period",
    experience:
      "total experience in years|total years of experience|years of professional experience",
    preferred: "preferred location|preferred work location",
    relocate:
      "willing to relocate|are you willing to relocate|open to relocation",
    available: "available start date|earliest start date|date available",
    tenth: "10th percentage|class 10 percentage",
    twelfth: "12th percentage|class 12 percentage",
    backlogs: "active backlogs|number of active backlogs",
    first: "first name|given name|legal name first name",
    last: "last name|family name|surname|legal name last name",
    full: "full name|name|your name|legal name|candidate name",
    email:
      "email|email address|e mail|e mail address|your email|email id|confirm email",
    phone:
      "phone|phone number|mobile|mobile number|contact number|telephone|mobile phone|cell phone",
    code: "country phone code|phone country code|calling code|dial code",
    country: "country|country region|country of residence|current country",
    city: "city|current city|town|city or town|city town|location city",
    state: "state|state province|province|region",
    zip: "zip|postal code|zip code|pin code|pincode|zip postal code",
    address: "address line 1|street address|address line one",
    github: "github|github url|github profile|github link",
    linkedin:
      "linkedin|linkedin profile|linkedin url|linkedin profile url|linkedin link",
    portfolio: "website|portfolio|portfolio url|personal website",
    school:
      "school|school or university|college|university|college name|institution name|school name",
    degree: "degree|degree type",
    major: "major|field of study|discipline|branch",
    grad: "graduation year|year of graduation|year of passing",
    cgpa: "cgpa|current cgpa",
    title: "job title|current job title|position title",
    company:
      "company|organization|company name|employer|current company|current employer",
    location: "work location",
    duties: "role description|job description|responsibilities",
    start: "start date|from",
    end: "end date|to",
    skills: "technical skills|skills",
    projects: "projects|describe your projects",
    bio: "tell us about yourself|tell me about yourself|about yourself",
  };
  const aliases = new Map(
    Object.entries(rules).flatMap(([k, v]) =>
      v.split("|").map((a) => [a, k] as const),
    ),
  );
  const locked =
    /\b(password|passcode|pan number|tax id|financial|bank|ethnic|racial|veterans|disabilities|pronouns|orientation|permission|legally|eligible to work|sponsor|sponsored|work permit|ssn|login|security code|one time|confirm identity|authorize|sign in|log in|captcha|verification|otp|consent|agree|certify|acknowledge|signature|gender|race|ethnicity|disability|veteran|sexual|religion|nationality|citizenship|authorized|authorised|authorization|sponsorship|visa|birth|social security|aadhaar|passport|criminal|privacy|terms|declaration)\b/;
  const nodes = query(
    document,
    "input,textarea,select,[role=combobox],[role=listbox][tabindex],button[aria-haspopup=listbox],[role=radio],[role=checkbox]",
  ).filter(
    (e) =>
      !e.matches(
        "[type=hidden],[type=button]:not([aria-haspopup]),[type=submit],[type=reset],[type=image],:disabled,[aria-disabled=true],[readonly]",
      ) &&
      (visible(e) || e.matches("input[type=file]")) &&
      !e.querySelector("input,textarea,select"),
  );
  const seen = new Set<unknown>(),
    used = new Set<string>();
  const auth = query(
    document,
    'input[type=password],input[autocomplete=one-time-code],iframe[src*="challenges.cloudflare.com"],iframe[src*="recaptcha/api2/bframe"],iframe[src*="hcaptcha"][title*="challenge"]',
  ).some(visible);
  const registration =
    auth &&
    req.mode === "fill" &&
    query(document, "input[type=password]").some(visible) &&
    (query(document, "input[autocomplete=new-password]").some(visible) ||
      query(document, "h1,h2,legend").some(
        (h) =>
          visible(h) &&
          /create (?:an |your )?account|sign up|register/i.test(h.innerText),
      ));
  if (auth && !registration)
    return [
      {
        label: "Complete sign-in or verification in the page, then fill again.",
        index: -1,
        state: "Manual",
      },
    ];
  if (registration)
    results.push({
      label:
        "Check registration details. Use Chrome for passwords and confirm creation yourself.",
      state: "Registration",
      index: -1,
    });
  for (const [index, e] of nodes.entries()) {
    if (req.index !== undefined && index !== req.index) continue;
    if (!e.isConnected) continue;
    const input = e as HTMLInputElement;
    const radio = e.matches("[role=radio],[type=radio]");
    const group = e.closest(
      '[role=radiogroup],fieldset,[role=listitem],[data-automation-id^="formField-"],[data-params]',
    );
    const ids = (node: Element) =>
      (node.getAttribute("aria-labelledby") || "")
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.innerText || "")
        .join(" ")
        .trim();
    const heading =
      group?.querySelector<HTMLElement>(
        "legend,[role=heading],label:not(:has(input))",
      )?.innerText || "";
    const caption = input.labels?.[0]?.cloneNode(true) as
      HTMLElement | undefined;
    caption
      ?.querySelectorAll("select,textarea,input,button")
      .forEach((child) => child.remove());
    const platform = e.closest(
      '[data-automation-id="questionItem"],[data-automation-id="questionItemRoot"],.application-question,.field, .application-field,.question, .fb-dib',
    );
    const prompt = platform
      ?.querySelector<HTMLElement>(
        '[data-automation-id="questionTitle"],.application-label,.question-title,legend,label:not(:has(input))',
      )
      ?.innerText.replace(/^\d+\.\s*/, "");
    const google = e
      .closest("[role=listitem]")
      ?.querySelector<HTMLElement>("[role=heading]")?.innerText;
    const raw =
      (radio &&
        group &&
        (ids(group) || group.getAttribute("aria-label") || heading)) ||
      caption?.textContent?.trim() ||
      google ||
      prompt ||
      ids(e) ||
      e.getAttribute("aria-label") ||
      heading ||
      input.placeholder ||
      input.name ||
      e.dataset.automationId ||
      e.id ||
      "";
    const label =
      raw
        .replace(/\s+/g, " ")
        .replace(/\s*\*\s*$/, "")
        .trim()
        .slice(0, 300) || "Unlabelled field";
    const key = norm(label).replace(/ required$/, "");
    const report = (state: string, editable = false) =>
      results.push({
        label,
        index,
        state,
        editable,
        ...(editable
          ? { limit: input.maxLength > 0 ? input.maxLength : 1200 }
          : {}),
        ...(results.length === 0 ? { job } : {}),
      });
    if (
      registration &&
      (!["first", "last", "full", "email", "phone"].includes(
        aliases.get(key) || "",
      ) ||
        !e.matches(
          "input:not([type]),input[type=text],input[type=email],input[type=tel]",
        ))
    )
      continue;
    if (req.label && label !== req.label) {
      report("Page changed");
      continue;
    }
    if (req.mode === "focus") {
      e.scrollIntoView({ block: "center" });
      e.focus();
      break;
    }
    if (input.type === "file") {
      if (
        !/\b(resume|cv|résumé|curriculum vitae)\b/i.test(
          label + " " + e.dataset.automationId,
        ) ||
        /cover letter/i.test(label)
      ) {
        if (req.mode === "fill") report("Manual");
        continue;
      }
      if (input.files?.length) {
        report("Already attached");
        continue;
      }
      if (req.mode === "attach" && req.resume) {
        if (!visible(e) && !input.labels?.length) {
          report("Attach manually");
          continue;
        }
        if (
          !confirm(
            "Attach " +
              req.resume.name +
              " to " +
              location.hostname +
              " (" +
              label +
              ")? This may upload immediately.",
          )
        )
          break;
        const dt = new DataTransfer();
        dt.items.add(
          new File(
            [
              Uint8Array.from(atob(req.resume.data.split(",")[1]), (c) =>
                c.charCodeAt(0),
              ),
            ],
            req.resume.name,
            { type: "application/pdf" },
          ),
        );
        input.files = dt.files;
        for (const type of ["input", "change"])
          input.dispatchEvent(new Event(type, { bubbles: true }));
        report("Attachment selected");
        break;
      }
      report("Use Attach résumé");
      continue;
    }
    if (req.mode === "attach") continue;
    const choice = e.matches(
      "[role=combobox],[role=listbox],[aria-haspopup=listbox],input[data-automation-id=searchBox]",
    );
    const text = e.matches(
      "textarea,input:is([type=text],[type=email],[type=url],[type=tel],[type=number],[type=date],[type=month],:not([type]))",
    );
    if (e.matches("[type=checkbox],[role=checkbox]")) {
      const employer = e.closest('[data-automation-id^="workExperience-"]');
      if (employer && /^(i )?currently work here$/.test(key) && safeChoice(e)) {
        const idx = query(document, '[data-automation-id^="workExperience-"]')
          .filter(
            (node) => visible(node) && /-\d+$/.test(node.dataset.automationId!),
          )
          .indexOf(employer as HTMLElement);
        const current = records[idx]?.current?.trim().toLowerCase();
        if (input.checked || e.getAttribute("aria-checked") === "true")
          report(current === "yes" ? "Existing" : "Check employment");
        else if (current === "yes") {
          e.click();
          await wait(180);
          report(
            input.checked || e.getAttribute("aria-checked") === "true"
              ? "Filled"
              : "Check employment",
          );
        } else report(current === "no" ? "Existing" : "Manual");
        continue;
      }
      const parent = e.closest(
        "[role=group],[role=listitem],fieldset,[data-automation-id=questionItem]",
      );
      const question =
        parent?.querySelector<HTMLElement>(
          "legend,[role=heading],[data-automation-id=questionTitle]",
        )?.innerText || "";
      const answer = Object.entries(req.answers || {}).find(
        ([q]) => norm(q) === norm(question),
      )?.[1];
      const option = e.getAttribute("aria-label") || caption?.textContent || "";
      if (
        !/^(?:technical skills|skills|programming languages|preferred locations|preferred work locations|frameworks)$/.test(
          norm(question),
        ) ||
        !answer ||
        !safeChoice(e) ||
        !option ||
        locked.test(norm(option))
      ) {
        report("Manual");
        continue;
      }
      if (input.checked || e.getAttribute("aria-checked") === "true") {
        report("Existing");
        continue;
      }
      if (answer.split(/[,;\n]/).some((item) => norm(item) === norm(option))) {
        e.click();
        report("Check selection");
      }
      continue;
    }
    if (radio) {
      const id = input.name || group || e;
      if (seen.has(id)) continue;
      seen.add(id);
    }
    if (
      locked.test(key) ||
      input.autocomplete === "one-time-code" ||
      input.type === "password" ||
      !key ||
      label === "Unlabelled field" ||
      (!radio && !choice && !text && !(e instanceof HTMLSelectElement))
    ) {
      report("Manual");
      continue;
    }
    const select = e instanceof HTMLSelectElement;
    const placeholder =
      /^(select|choose|please select|select one|select an option|choose an option)?$/;
    if (
      choice &&
      e
        .closest('[data-automation-id^="formField-"]')
        ?.querySelector(
          '[data-automation-id="selectedItem"],[data-automation-id="promptSelectedOption"]',
        )
    ) {
      report("Existing");
      continue;
    }
    if (
      !radio &&
      (select
        ? input.value
        : choice
          ? !placeholder.test(norm(input.value || e.innerText || ""))
          : input.value)
    ) {
      report("Existing");
      continue;
    }
    const workday = e.closest<HTMLElement>(
      '[data-automation-id^="formField-"]',
    );
    const wdKey = workday?.dataset.automationId?.slice(10) || "";
    const wd: Record<string, string> = {
      phoneDeviceType: "phoneType",
      countryPhoneCode: "code",
      country: "country",
      location: "location",
      degree: "degree",
      overallResult: "cgpa",
      school: "school",
      city: "city",
      legalNameSection_firstName: "first",
      legalNameSection_lastName: "last",
      addressLine1: "address",
      countryRegion: "state",
      postalCode: "zip",
      phoneNumber: "phone",
      schoolName: "school",
      fieldOfStudy: "major",
      jobTitle: "title",
      companyName: "company",
      roleDescription: "duties",
    };
    const autocomplete: Record<string, string> = {
      "given-name": "first",
      "family-name": "last",
      "postal-code": "zip",
      "address-level2": "city",
      "address-level1": "state",
      "address-line1": "address",
      "country-name": "country",
      email: "email",
      tel: "phone",
    };
    const field =
      (Object.hasOwn(wd, wdKey) ? wd[wdKey] : undefined) ||
      aliases.get(key) ||
      (Object.hasOwn(autocomplete, input.autocomplete)
        ? autocomplete[input.autocomplete]
        : undefined);
    const saved = registration
      ? undefined
      : Object.entries(req.answers || {}).find(([q]) => norm(q) === key)?.[1];
    const wdDate = e.closest<HTMLElement>(
      '[data-automation-id="formField-startDate"],[data-automation-id="formField-endDate"]',
    );
    const dateKey = wdDate?.dataset.automationId?.includes("startDate")
      ? "start"
      : "end";
    const part = e.dataset.automationId?.match(
      /^dateSection(Year|Month)-input$/,
    )?.[1];
    const educationGroup = e.closest<HTMLElement>(
      '[data-automation-id^="education-"],[data-education-index]',
    );
    const jobGroup = e.closest<HTMLElement>(
      '[data-automation-id^="workExperience-"],[data-work-index]',
    );
    const sectionSelector =
      field && schools.has(field)
        ? '[data-automation-id^="education-"],[data-automation-id="educationSection"],[data-education-index]'
        : '[data-automation-id^="workExperience-"],[data-automation-id="workExperienceSection"],[data-work-index]';
    const section =
      educationGroup || jobGroup || e.closest<HTMLElement>(sectionSelector);
    const isSchool = !!educationGroup || !!(field && schools.has(field));
    const number = section
      ? query(
          document,
          isSchool
            ? '[data-automation-id^="education-"],[data-education-index]'
            : '[data-automation-id^="workExperience-"],[data-work-index]',
        )
          .filter(
            (node) =>
              visible(node) &&
              (!node.dataset.automationId ||
                /-\d+$/.test(node.dataset.automationId)),
          )
          .indexOf(section)
      : 0;
    const record = isSchool
      ? education[Math.max(number, 0)]
      : jobGroup || (field && jobs.has(field)) || wdDate
        ? records[Math.max(number, 0)]
        : p;
    if (!record) {
      report("Add history");
      continue;
    }
    const schoolYear =
      educationGroup && part === "Year" && wdDate
        ? record[dateKey === "start" ? "enrolled" : "grad"]
        : "";
    const date =
      schoolYear ||
      (wdDate && part && /^\d{4}-(0[1-9]|1[0-2])$/.test(record[dateKey])
        ? record[dateKey].split("-")[part === "Year" ? 0 : 1]
        : "");
    const dateId = (isSchool ? "school" : "job") + number + dateKey + part;
    if (date && used.has(dateId)) {
      report("Repeated date");
      continue;
    }
    if (date) used.add(dateId);
    const val =
      req.value ||
      date ||
      saved ||
      (field === "full" && p.first && p.last
        ? p.first + " " + p.last
        : field
          ? record[field]
          : "");
    if (
      !val ||
      (["start", "end"].includes(field || "") &&
        input.type !== "month" &&
        !saved &&
        !date &&
        !req.value)
    ) {
      report(
        "Review",
        (text || radio || select || choice) && !field && !registration,
      );
      continue;
    }
    if (!date && field && used.has(number + field) && !saved && !req.value) {
      report("Repeated field");
      continue;
    }
    if (field && !date) used.add(number + field);
    try {
      if (radio) {
        const options = nodes.filter(
          (o) =>
            o.matches("[role=radio],[type=radio]") &&
            (input.name
              ? (o as HTMLInputElement).name === input.name
              : group?.contains(o)),
        );
        if (
          options.some(
            (o) =>
              (o as HTMLInputElement).checked ||
              o.getAttribute("aria-checked") === "true",
          )
        ) {
          report("Existing");
          continue;
        }
        const match = options.filter(
          (o) =>
            norm(
              o.getAttribute("aria-label") ||
                (o as HTMLInputElement).labels?.[0]?.innerText ||
                o.innerText,
            ) === norm(val),
        );
        if (match.length !== 1 || !safeChoice(match[0])) {
          report("Check options");
          continue;
        }
        match[0].click();
        await wait(80);
        report(
          (match[0] as HTMLInputElement).checked ||
            match[0].getAttribute("aria-checked") === "true"
            ? "Filled"
            : "Check selection",
        );
        continue;
      }
      let value = val;
      if (select) {
        const matches = Array.from(e.options).filter(
          (o) => !o.disabled && norm(o.text) === norm(val),
        );
        if (matches.length !== 1) {
          report("Check options");
          continue;
        }
        value = matches[0].value;
      }
      if (choice && !select) {
        if (!safeChoice(e)) {
          report("Manual");
          continue;
        }
        e.click();
        if (text) {
          Object.getOwnPropertyDescriptor(
            HTMLInputElement.prototype,
            "value",
          )!.set!.call(e, val);
          e.dispatchEvent(new Event("input", { bubbles: true }));
        }
        let found = false;
        for (let i = 0; i < 10; i++) {
          await wait(125);
          const root = document.getElementById(
            e.getAttribute("aria-controls") || "",
          );
          const options = query(
            root || document,
            "[role=option],[data-automation-id=promptOption]",
          ).filter(
            (o) =>
              visible(o) &&
              safeChoice(o) &&
              norm(o.innerText || o.getAttribute("aria-label") || "") ===
                norm(val),
          );
          if (options.length === 1) {
            options[0].click();
            found = true;
            break;
          }
        }
        if (!found)
          e.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
          );
        if (found) await wait(150);
        const selected = e
          .closest('[data-automation-id^="formField-"]')
          ?.querySelector<HTMLElement>(
            '[data-automation-id="selectedItem"],[data-automation-id="promptSelectedOption"]',
          );
        const confirmed =
          norm(selected?.innerText || e.innerText || "") === norm(val);
        report(
          found
            ? confirmed
              ? "Filled"
              : "Check selection"
            : "Choose manually",
        );
        continue;
      }
      if (input.maxLength >= 0 && value.length > input.maxLength) {
        report("Too long");
        continue;
      }
      const proto = select
        ? HTMLSelectElement.prototype
        : e instanceof HTMLTextAreaElement
          ? HTMLTextAreaElement.prototype
          : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(e, value);
      for (const type of ["input", "change"])
        e.dispatchEvent(new Event(type, { bubbles: true }));
      await wait(20);
      report(
        e.isConnected && input.value === value && input.validity.valid
          ? "Filled"
          : "Check entry",
      );
    } catch {
      report("Review");
    }
  }
  return results;
}
