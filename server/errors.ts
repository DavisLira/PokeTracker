/** Erro com mensagem que pode ser mostrada ao jogador. */
export class UserError extends Error {
  readonly status: 400 | 401 | 403 | 404 | 409 | 429
  constructor(message: string, status: 400 | 401 | 403 | 404 | 409 | 429 = 400) {
    super(message)
    this.status = status
  }
}
