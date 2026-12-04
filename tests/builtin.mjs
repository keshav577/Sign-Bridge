// Checks that the built-in letter and word rules do not contradict each other.
// Artificial check only: it says nothing about how well real hands match the rules.
import { BUILTIN_LETTERS, BUILTIN_WORDS, rankBuiltIn } from "../src/lib/signClassifier.js";
function ideal(rules) {
  const f = { ext: [0, 0, 0, 0], thumbOut: 0, thumbExt: 0, pinch: 0, thumbMiddle: 0, spreadIM: 0, thumbUp: 0, axisUp: 1, crossIM: 0, tIdx: 0, tMid: 0, tRing: 0, tPinky: 0 };
  for (const [n, t] of rules) {
    if (/^e[1-4]$/.test(n)) f.ext[Number(n[1]) - 1] = t;
    else f[n] = t;
  }
  return f;
}
let bad = 0;
for (const [mode, table] of [["letters", BUILTIN_LETTERS], ["words", BUILTIN_WORDS]]) {
  for (const [label, rules] of Object.entries(table)) {
    const [a, b] = rankBuiltIn(ideal(rules), mode);
    if (a.label !== label || (a.s - b.s) / a.s < 0.25) {
      bad++;
      console.log(`CONFLICT ${mode} ${label}: best=${a.label}, runner-up=${b.label}`);
    }
  }
}
const missing = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").filter((c) => !BUILTIN_LETTERS[c]);
console.log(bad ? `${bad} conflicts` : "built-in rules consistent", "| letters without a built-in rule:", missing.join(" "));
process.exit(bad ? 1 : 0);
