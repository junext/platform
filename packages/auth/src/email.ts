export type AuthEmailKind = 'email-verification' | 'password-reset'

export interface AuthEmailMessage {
  readonly kind: AuthEmailKind
  readonly to: string
  readonly userName: string
  readonly url: string
}

/** Provider boundary implemented by each consuming application. */
export interface AuthEmailProvider {
  send(message: AuthEmailMessage): Promise<void>
}
