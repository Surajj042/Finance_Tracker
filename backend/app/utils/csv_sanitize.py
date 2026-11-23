"""CSV export sanitization + RFC-4180 parsing.

- escape_csv_field: formula-injection (CSV DDE) defense, parity port of the
  escapeCsvField helper used by the Next.js export routes.
- parse_csv: robust RFC-4180 state-machine parser (quoted commas, escaped
  quotes, CRLF), parity port of the parser in import-dialog.tsx — needed by the
  backend /transactions/import endpoint.
"""

import re

_DANGEROUS_PREFIX = re.compile(r"^[=+\-@\t\r]")


def escape_csv_field(value: str | float | None) -> str:
    """Neutralize formula-injection triggers and quote the field RFC-4180 style."""
    if value is None:
        return '""'
    text = str(value)
    if _DANGEROUS_PREFIX.match(text):
        text = "'" + text
    return '"' + text.replace('"', '""') + '"'


def parse_csv(text: str) -> list[list[str]]:
    """Parse CSV into rows of trimmed string cells; drops fully-empty rows."""
    rows: list[list[str]] = []
    current_row: list[str] = []
    current_field: list[str] = []
    inside_quotes = False

    chars = list(text)
    length = len(chars)
    i = 0
    while i < length:
        char = chars[i]
        next_char = chars[i + 1] if i + 1 < length else ""

        if inside_quotes:
            if char == '"' and next_char == '"':
                current_field.append('"')
                i += 1
            elif char == '"':
                inside_quotes = False
            else:
                current_field.append(char)
        else:
            if char == '"':
                inside_quotes = True
            elif char == ",":
                current_row.append("".join(current_field).strip())
                current_field = []
            elif char == "\r":
                if next_char == "\n":
                    i += 1
                current_row.append("".join(current_field).strip())
                current_field = []
                if any(cell for cell in current_row):
                    rows.append(current_row)
                current_row = []
            elif char == "\n":
                current_row.append("".join(current_field).strip())
                current_field = []
                if any(cell for cell in current_row):
                    rows.append(current_row)
                current_row = []
            else:
                current_field.append(char)
        i += 1

    if current_field or current_row:
        current_row.append("".join(current_field).strip())
        current_field = []
        if any(cell for cell in current_row):
            rows.append(current_row)

    return rows
