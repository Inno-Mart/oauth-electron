/** Anything that went wrong signing in. */
export declare class InnoIdError extends Error {
  /** An OAuth error (access_denied, invalid_grant…) or one of ours: cancelled, timeout, no_local_port, network_error, state_mismatch, invalid_id_token. */
  readonly code: string
  constructor(code: string, message?: string)
}

export declare const DEFAULT_ISSUER: string

export interface InnoIdConfig {
  /** From the developer cabinet. The app must be of the native kind. */
  clientId: string
  /** The path of the redirect URI; /callback by default. */
  callbackPath?: string
  /** How long to wait for the browser, ms; 5 minutes by default. */
  timeout?: number
  /** HTML shown in the browser after signing in. */
  donePage?: string
  /** Opens the browser; shell.openExternal by default. */
  openUrl?: (url: string) => void | Promise<void>
  /** openid, profile and email by default. Add phone, or offline_access for a refresh token. */
  scopes?: string[]
  /** https://id.innomart.uz by default. */
  issuer?: string
  fetch?: typeof fetch
}

export interface SignInOptions {
  prompt?: 'login' | 'consent' | 'select_account' | 'none'
  /** Fills the email or phone on the sign-in page. */
  loginHint?: string
  /** uz or ru. */
  locale?: string
}

export interface InnoIdUser {
  /** Permanent: find the person in your database by it. */
  id: string
  name: string | null
  givenName: string | null
  familyName: string | null
  picture: string | null
  email: string | null
  emailVerified: boolean
  phone: string | null
  phoneVerified: boolean
  locale: string | null
}

export interface InnoIdSession {
  accessToken: string
  /** Only with the offline_access scope. */
  refreshToken: string | null
  /** Send it to your server to sign the person in there. */
  idToken: string | null
  /** When accessToken expires, in ms since 1970. */
  expiresAt: number
  /** Null only after refresh() without a new ID token. */
  user: InnoIdUser | null
}

export declare class InnoId {
  constructor(config: InnoIdConfig)
  signIn(options?: SignInOptions): Promise<InnoIdSession>
  /** Stops waiting for the browser: signIn() fails with the code "cancelled". */
  cancel(): void
  /** The old refresh token stops working: store the new one. */
  refresh(refreshToken: string): Promise<InnoIdSession>
  userInfo(accessToken: string): Promise<InnoIdUser>
  revoke(token: string): Promise<void>
}
