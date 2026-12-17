export type Question = { id: number; label: string; limit: number };
export type Batch = {
  questions: Question[];
  facts: Record<string, string>;
  job: string;
};
const allowed = [
  "skills",
  "projects",
  "bio",
  "duties",
  "degree",
  "major",
  "title",
  "achievements",
];
export function clean(text: string, max: number) {
  return text
    .replace(
      /https?:\/\/\S+|[\w.+-]+@[\w.-]+\.[a-z]+|\+?\d[\d ().-]{7,}\d/gi,
      "[removed]",
    )
    .replace(/[\x00-\x1f]/g, " ")
    .trim()
    .slice(0, max);
}
export function eligible(q: string) {
  return (
    q.length >= 10 &&
    !/\b(password|credential|signature|consent|agree|authorization|sponsorship|passport|ssn|gender|ethnicity|disability|race|religion|veteran|visa|criminal|birthday|salary|compensation|ctc|pay|age|expected|address|phone|email|date|yes or no|nationality|citizenship|identity|bank|aadhaar|sexual|verification|tax|legal|pronouns)\b/i.test(
      q,
    )
  );
}
export function batch(
  profile: Record<string, string>,
  job: string,
  questions: Question[],
): Batch {
  const facts: Record<string, string> = {};
  for (const key of allowed)
    if (typeof profile[key] === "string" && profile[key].trim())
      facts[key] = clean(profile[key], 800);
  if (
    !Object.keys(facts).length ||
    !Array.isArray(questions) ||
    !questions.length ||
    questions.length > 8
  )
    throw Error("Invalid batch");
  const seen = new Set();
  return {
    facts,
    job: clean(job, 1800),
    questions: questions.map(({ id, label, limit }) => {
      if (
        !Number.isSafeInteger(id) ||
        id < 0 ||
        seen.has(id) ||
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 1200 ||
        !eligible(label)
      )
        throw Error("Invalid question");
      seen.add(id);
      return { id, label: clean(label, 300), limit };
    }),
  };
}
export function validate(data: unknown, input: Batch) {
  if (!Array.isArray(data) || data.length > input.questions.length)
    throw Error("Invalid output");
  const valid: { id: number; answer: string }[] = [];
  for (const row of data) {
    const q = input.questions.find((q) => q.id === row?.id);
    if (
      !q ||
      typeof row.answer !== "string" ||
      data.filter((x) => x?.id === q.id).length !== 1
    )
      continue;
    const answer: string = row.answer.trim();
    const words = q.label.match(/(\d+)\s*[- ]?words?\b/i)?.[1];
    if (
      !answer ||
      answer.length > q.limit ||
      (words && answer.split(/\s+/).length > Number(words)) ||
      /NEED[_ ]DETAILS|\[removed\]|https?:|<[^>]+>|\S+@\S+/i.test(answer)
    )
      continue;
    const evidence: string[] =
      Object.values(input.facts)
        .join(" ")
        .match(/\d+(?:\.\d+)?/g) || [];
    if (answer.match(/\d+(?:\.\d+)?/g)?.some((n) => !evidence.includes(n)))
      continue;
    valid.push({ id: q.id, answer });
  }
  return valid;
}
