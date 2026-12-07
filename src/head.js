"use strict";
function toDrafts(s) {
  const plates = s.plates && s.plates.length ? s.plates : [45, 35, 25, 10, 5, 2.5];
  return { dl: String(s.dl), benchW: String(s.benchW), benchR: String(s.benchR), row1: String(s.row1), pull: String(s.pull), pace: fmtPace(s.pace), longBase: String(s.longBase), start: s.start, bar: String(s.bar || 45), plates: plates.join(", ") };
}
WARM.long = ""; /* run card already includes the warm-up */
