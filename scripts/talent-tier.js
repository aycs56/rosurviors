// Riding and Grand Peco are one-rank traits. Their branches have only 2
// available ranks below row 1 and 19 below row 4. Keep effects/max ranks intact.
export function localTalentTier(job, branch, row) {
  if ((job === 'knight' || job === 'crusader') && branch === 0) {
    if (row === 1) return 2;
    if (row === 4) return 19;
  }
  return row * 5;
}
