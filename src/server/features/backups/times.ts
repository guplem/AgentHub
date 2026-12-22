export interface BackupTimes {
  // How long an agent's folder must be quiet before its copy starts.
  readonly settleMs: number;
  // A folder that never rests is copied at least this often.
  readonly maxWaitMs: number;
  // Every agent is compared this often, for the changes that the system did not tell.
  readonly checkMs: number;
  readonly awayRetryMs: number;
  readonly retryMs: number;
  // The chats that a cloud program still brings are looked for this often.
  readonly arrivalsMs: number;
}

export const usualTimes: BackupTimes = {
  settleMs: 4_000,
  maxWaitMs: 60_000,
  checkMs: 10 * 60_000,
  awayRetryMs: 30_000,
  retryMs: 60_000,
  arrivalsMs: 2 * 60_000,
};
