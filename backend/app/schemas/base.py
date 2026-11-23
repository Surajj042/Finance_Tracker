"""Pydantic v2 schema base.

All API JSON is camelCase to match the existing TypeScript entity shapes
(types/finance.ts) exactly, so the frontend keeps its types unchanged:
snake_case attributes in Python, camelCase on the wire.
"""

from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel


class ApiModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
    )


class ApiBody(ApiModel):
    """Catch-all request body for endpoints that read fields ad hoc.

    extra="allow" is REQUIRED here: Pydantic v2 defaults to extra="ignore",
    which silently dropped every unknown key — an empty model meant PATCH
    /profile and PATCH /profile/preferences were silent no-ops. Declared
    response schemas (CategoryOut, AccountOut, …) stay strict on ApiModel."""
    model_config = ConfigDict(extra="allow")
