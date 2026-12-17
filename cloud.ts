import { batch, validate, type Question } from "./protocol";
type Access = { host: string; token: string };
function check(host: string, token: string): Access {
  if (
    !/^[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(host) ||
    !/^[a-f0-9]{64}$/.test(token)
  )
    throw Error("Invalid ApplyMate invite");
  return { host, token };
}
async function post(
  access: Access,
  path: string,
  body: unknown,
  signal?: AbortSignal,
) {
  const { host, token } = check(access.host, access.token);
  const timeout = AbortSignal.timeout(32000);
  const response = await fetch("https://" + host + "/" + path, {
    method: "POST",
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok)
    throw Error(
      response.status === 401
        ? "Invite rejected"
        : response.status === 429
          ? "Group or member limit reached"
          : "Shared writer unavailable",
    );
  return response.json();
}
export async function connect(code: string) {
  const [host, token] = code.trim().split(":");
  const access = check(host, token);
  if (
    !(await chrome.permissions.request({ origins: ["https://" + host + "/*"] }))
  )
    throw Error("Permission declined");
  if ((await post(access, "session", {})).ok !== true)
    throw Error("Connection failed");
  await chrome.storage.local.set({ access });
  return host;
}
export async function remote(
  profile: Record<string, string>,
  job: string,
  questions: Question[],
  signal: AbortSignal,
) {
  const { access } = await chrome.storage.local.get("access");
  if (!access) throw Error("Sign in under My profile");
  const input = batch(profile, job, questions);
  const response = await post(access as Access, "draft", input, signal);
  return validate(response.answers, input);
}
