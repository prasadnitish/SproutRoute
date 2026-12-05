export interface SocialImport {
  source: string;
  text?: string;
}

export interface SocialCandidate {
  name: string;
  /** True when the name is only a social handle (such as "@sdnhm"); review asks for the place's real name. */
  needsName?: boolean;
  destination: string;
  category: "eat" | "cafe" | "drink" | "attraction" | "stay" | "shop" | "activity" | "viewpoint" | "other";
  channel?: string;
  evidence: string;
  tip: string;
  family: string;
}

export interface SocialExtraction {
  status: "review" | "needs_evidence";
  origin: "supplied" | "title";
  candidates: SocialCandidate[];
}

export interface SavedSocialPlace extends SocialCandidate {
  placeId: string;
  source: string;
  locked: boolean;
}

export interface AccountRemovalProof {
  appleClientId?: string;
  appleAuthorizationCode?: string;
  manualAppleRevocation?: boolean;
}
export interface AccountMergeRequest extends AccountRemovalProof {
  sourceAccessToken: string;
  confirm: true;
}
export interface AccountLifecycleResponse {
  ok: true;
  manualAppleRevocation?: true;
}

export interface PrivateConnectorMetadata {
  resource: string;
  resource_name: string;
  authorization_servers: string[];
  scopes_supported: ["openid"];
  bearer_methods_supported: ["header"];
}

export interface SavedTripSummaryPage {
  trips: { id: string; destination: string; updated_at: string }[];
  next: string | null;
}

export interface MeteredSocialImport extends SocialImport {
  requestId: string;
}

export interface SocialBillingStatus {
  plan: "free" | "premium";
  limit: number;
  freeLimit: number;
  premiumLimit: number;
  used: number;
  remaining: number;
  resetsAt: string;
  /** false in the production free tier, where there is nothing to buy; true in staging. */
  purchasable: boolean;
}

/** OAuth providers the web client can offer. */
export type WebOAuthProvider = "google" | "apple";

/** GET /api/v1/social-save/config: public settings for the web sign-in client. 503 when sign-in is unavailable. */
export interface AccountSignInConfig {
  /** Supabase project URL. */
  url: string;
  /** Supabase publishable (anon) key. */
  key: string;
  /**
   * OAuth buttons the web shows, from AUTH_WEB_PROVIDERS. Empty means email code is the only
   * sign-in on web: a provider is listed only once its web OAuth is set up in Supabase Auth.
   */
  providers: WebOAuthProvider[];
}
