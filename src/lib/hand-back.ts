// QA-101 (browser-safe): the hand-back screen and the flag that tells every tab of this browser that the consent
// screen is turned to a candidate. The server keeps the same flag on the HR session (src/lib/candidate-screen.ts).
export const HANDBACK_PAGE = "/hand-back";
export const CANDIDATE_SCREEN_KEY = "hf-candidate-screen"; // localStorage: shared by every tab, survives a reload
