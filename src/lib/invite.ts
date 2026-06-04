export const defaultInviteCode = "743342";

export function expectedInviteCode() {
  return process.env.INVITE_CODE?.trim() || defaultInviteCode;
}

export function inviteCodeMatches(value: string) {
  return value.trim() === expectedInviteCode();
}
