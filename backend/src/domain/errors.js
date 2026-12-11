export class DomainError extends Error {
  constructor(code, message, statusCode = 400, details = undefined) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }

  toJSON() {
    const payload = { code: this.code, message: this.message };
    if (this.details !== undefined) {
      payload.details = this.details;
    }
    return { error: payload };
  }
}

export class ValidationError extends DomainError {
  constructor(message, details = []) {
    super('VALIDATION_ERROR', message, 400, details);
  }
}

export class NotFoundError extends DomainError {
  constructor(message) {
    super('NOT_FOUND', message, 404);
  }
}

export class ConflictError extends DomainError {
  constructor(message, details = undefined) {
    super('CONFLICT', message, 409, details);
  }
}
