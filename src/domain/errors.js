export class DomainError extends Error {
  constructor(code, message, statusCode, extra = {}) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.statusCode = statusCode;
    Object.assign(this, extra);
  }

  toJSON() {
    const payload = {
      code: this.code,
      message: this.message
    };
    if (this.details !== undefined) payload.details = this.details;
    if (this.conflicts !== undefined) payload.conflicts = this.conflicts;
    if (this.suggestedSlot !== undefined) payload.suggestedSlot = this.suggestedSlot;
    if (this.appointmentId !== undefined) payload.appointmentId = this.appointmentId;
    if (this.currentStatus !== undefined) payload.currentStatus = this.currentStatus;
    return { error: payload };
  }
}

export class ValidationError extends DomainError {
  constructor(message, details = []) {
    super('VALIDATION_ERROR', message, 400, { details });
  }
}

export class NotFoundError extends DomainError {
  constructor(message, appointmentId) {
    super('NOT_FOUND', message, 404, { appointmentId });
  }
}

export class ConflictError extends DomainError {
  constructor(message, { conflicts = [], suggestedSlot = null } = {}) {
    super('CONFLICT', message, 409, { conflicts, suggestedSlot });
  }
}

export class InvalidStateError extends DomainError {
  constructor(message, { appointmentId, currentStatus } = {}) {
    super('INVALID_STATE', message, 409, { appointmentId, currentStatus });
  }
}
