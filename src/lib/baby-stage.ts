// Whether a customer's message says the baby is already born ("B") or they're
// still expecting ("P"); null when it doesn't say. Talk about a future birth
// ("will be born", "not born yet", "before the baby is born") counts as expecting.
const FUTURE_BIRTH = /\b(will be born|is not born|isn'?t born|not (yet )?born|yet to (be born|deliver)|(before|when|once|after) (the |my |our )?baby('?s)? (is |gets )?(born|arrives?|comes?)|due (date|on|in|next|this)|edd)\b/i;
const BORN = new RegExp(
  [
    String.raw`\b(baby|son|daughter|she|he|boy|girl|twins?) (is|was|were) (born|delivered)`,
    String.raw`\b(was|were|got) born\b`,
    String.raw`\bborn (on|last|yesterday|today|this|in the|at)\b`,
    String.raw`\b(i|we|wife|she) (have |has )?(delivered|gave birth)\b`,
    String.raw`\bgot delivered\b`,
    String.raw`\bbaby born\b`,
    String.raw`\bgave birth\b`,
    String.raw`\bjust had (a|my|our|the) (baby|boy|girl|son|daughter|twins)\b`,
    String.raw`\bbaby (is|came|has come|at) home\b`,
    String.raw`\b(new ?born|baby) (is|of) (\d+|one|two|three|four|five|six|seven|eight|nine|ten)[\s-]*(days?|weeks?|months?)\b`,
    String.raw`\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)[\s-]*(days?|weeks?|months?)[\s-]*old\b`,
    String.raw`\bbaby stage: (baby )?(at home|born)\b`,
  ].join("|"),
  "i"
);
const EXPECTING = /\b(pregnan\w*|expecting|trimester|weeks? pregnant|months? pregnant|still expecting|baby stage: expecting)\b/i;
export function babyStageFromText(text: string | null | undefined): "B" | "P" | null {
  const t = String(text ?? "");
  if (!t.trim()) return null;
  const born = BORN.test(t);
  if (FUTURE_BIRTH.test(t) && !/\b(was|were|got) born\b|\bgave birth\b|\bdelivered (on|last|yesterday|today)\b/i.test(t)) return "P";
  if (born) return "B";
  if (EXPECTING.test(t)) return "P";
  return null;
}

// The chat's answer to "is your baby home, or still expecting?", from everything the visitor
// wrote, newest first. "" when it isn't clear: "nurse at home" says nothing about the baby.
const SHORT_BORN = /^(yes[, ]*)?((already |baby |she'?s |he'?s |at )*(home|here|arrived|born|delivered)|baby came( home)?)[.! ]*$/i;
export function chatBabyStatus(userMessages: string[]): "Born" | "Expecting" | "" {
  for (const text of [...userMessages].reverse()) {
    const stage = babyStageFromText(text) ?? (SHORT_BORN.test(text.trim()) ? "B" : null);
    if (stage) return stage === "B" ? "Born" : "Expecting";
  }
  return "";
}
