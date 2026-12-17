// Runs inside the same Workday document as the field engine.
export async function workday(
  action: "prepare" | "next",
  counts: number[],
  expected: string,
) {
  const visible = (e: Element) =>
    !!e.getClientRects().length &&
    getComputedStyle(e).visibility === "visible" &&
    !e.closest("[hidden],[aria-hidden=true],[inert]");
  const all = (selector: string, root: ParentNode = document) =>
    Array.from(root.querySelectorAll<HTMLElement>(selector)).filter(visible);
  const text = (e?: HTMLElement) =>
    e?.innerText.trim().replace(/\s+/g, " ") || "";
  const pause = (ms: number) =>
    new Promise((resolve) => setTimeout(resolve, ms));
  const stage = () =>
    text(
      all(
        '[data-automation-id="pageHeaderTitle"],[data-automation-id="pageHeader"] h2,[aria-current=step]',
      )[0] || all("main h2,main h1")[0],
    );
  const step = stage();
  const stop = (reason: string) => ({ step, reason });
  if (
    !/(^|\.)myworkdayjobs\.com$/.test(location.hostname) &&
    location.hostname !== "localhost"
  )
    return stop("Open a Workday application first.");
  if (
    all(
      'input[type=password],input[autocomplete=one-time-code],iframe[src*="captcha"],[role=dialog]',
    ).length
  )
    return stop("Complete the open dialog or sign-in, then resume.");
  if (
    /review|submit|confirmation/i.test(step) ||
    all("button").some((b) => /^submit( application)?$/i.test(text(b)))
  )
    return stop("Review the application. Only you can submit.");
  if (
    !/^(my information|my experience|application questions(?: \d+)?|voluntary disclosures|self identify|contact information)$/i.test(
      step,
    )
  )
    return stop(
      "Unrecognized step. Open the application form or use Fill this page.",
    );
  const errors = () =>
    all(
      "[data-automation-id=errorMessage],[data-automation-id=errorMessageContainer],[role=alert],[aria-invalid=true],input:invalid,select:invalid,textarea:invalid",
    );
  if (action === "next") {
    if (expected !== step)
      return stop("Step changed. Review the current page.");
    await pause(350);
    const required = all("[aria-required=true]").find((node) => {
      if (
        node instanceof HTMLInputElement ||
        node instanceof HTMLSelectElement ||
        node instanceof HTMLTextAreaElement
      )
        return (
          !node.value &&
          !node
            .closest('[data-automation-id^="formField-"]')
            ?.querySelector(
              "[data-automation-id=selectedItem],[data-automation-id=promptSelectedOption]",
            )
        );
      return node.matches("[role=radiogroup]")
        ? !node.querySelector("[aria-checked=true],input:checked")
        : /^(select one|choose|select)?$/i.test(text(node));
    });
    const issue = errors()[0] || required;
    if (issue) {
      issue.scrollIntoView({ block: "center" });
      return stop(
        "Correct the highlighted validation error. " +
          text(issue).slice(0, 150),
      );
    }
    const buttons = all(
      'button[data-automation-id="bottom-navigation-next-button"],button[data-automation-id="saveAndContinueButton"]',
    );
    const next = buttons[0];
    if (
      stage() !== step ||
      buttons.length !== 1 ||
      !next.matches(":enabled") ||
      next.matches("[aria-disabled=true]") ||
      !/^(save (and|&) continue|next|continue)$/i.test(text(next)) ||
      /submit/i.test(next.getAttribute("aria-label") || "")
    )
      return stop("Continue manually. No unambiguous Next button.");
    next.click();
    for (let i = 0; i < 40; i++) {
      await pause(200);
      const nextStep = stage();
      if (nextStep && step !== nextStep) {
        await pause(450);
        return stop("");
      }
      const error = errors()[0];
      if (error)
        return stop("Workday needs a correction. " + text(error).slice(0, 150));
    }
    return stop(
      "Waiting for a different step. Check the page before resuming.",
    );
  }
  if (/^my experience$/i.test(step)) {
    for (const [i, kind] of ["workExperience", "education"].entries()) {
      const rows = () =>
        all('[data-automation-id^="' + kind + '-"]').filter((e) =>
          new RegExp("^" + kind + "-\\d+$").test(e.dataset.automationId!),
        );
      const target = counts[i];
      if (!target) continue;
      const section = all(
        '[data-automation-id="' +
          kind +
          'Section"],[data-automation-id="' +
          kind +
          '"]',
      )[0];
      const add = () =>
        all("button").filter(
          (b) =>
            b.dataset.automationId === kind + "-add-button" ||
            b.dataset.automationId ===
              "add" + kind[0].toUpperCase() + kind.slice(1) ||
            (section?.contains(b) && /^add( another)?$/i.test(text(b))),
        );
      if (!section && !rows().length && !add().length) continue;
      while (rows().length < target) {
        const before = rows().length;
        const candidates = add();
        const button = candidates[0];
        if (
          candidates.length !== 1 ||
          !button.matches(":enabled") ||
          !/^add( another| work experience| education)?$/i.test(text(button)) ||
          stage() !== step
        )
          return stop(
            "Add the missing " +
              (i ? "education" : "employment") +
              " rows, then resume.",
          );
        button.click();
        for (let k = 0; k < 20 && rows().length === before; k++)
          await pause(120);
        if (rows().length !== before + 1)
          return stop("Check the new history row before continuing.");
        await pause(200);
      }
    }
  }
  return stop("");
}
