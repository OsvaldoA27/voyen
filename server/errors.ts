export class AppError extends Error {
  status: 400 | 401 | 403 | 404 | 409 | 422 | 429 | 502
  constructor(status: AppError['status'], message: string) {
    super(message)
    this.status = status
  }
}
export const notFound = (what = 'No existe') => new AppError(404, what)
