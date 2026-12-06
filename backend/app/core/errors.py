"""Domain exceptions mapped to HTTP responses by one handler in main.py.

Services raise these instead of HTTPException so the business layer stays
framework-agnostic (plan §1 layering contract).
"""

from fastapi import HTTPException, status


class AppError(Exception):
    status_code = status.HTTP_400_BAD_REQUEST
    detail = "Bad request"

    def __init__(self, detail: str | None = None) -> None:
        if detail:
            self.detail = detail
        super().__init__(self.detail)

    def to_http(self) -> HTTPException:
        return HTTPException(self.status_code, self.detail)


class NotFoundError(AppError):
    status_code = status.HTTP_404_NOT_FOUND
    detail = "Not found"


class PermissionDeniedError(AppError):
    status_code = status.HTTP_403_FORBIDDEN
    detail = "Access denied"


class ValidationError(AppError):
    status_code = 422  # Unprocessable Content
    detail = "Validation failed"


class ConflictError(AppError):
    status_code = status.HTTP_409_CONFLICT
    detail = "Conflict"


class ServiceUnavailableError(AppError):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    detail = "External service unavailable"


class RateLimitError(AppError):
    status_code = status.HTTP_429_TOO_MANY_REQUESTS
    detail = "Too many AI requests — please wait a moment and try again"

