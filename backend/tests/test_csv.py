"""Parity tests for CSV sanitization + RFC-4180 parsing
(mirror of src/lib/repairs.test.ts)."""

from app.utils.csv_sanitize import escape_csv_field, parse_csv


class TestParseCsv:
    def test_standard_rows(self):
        csv = "Date,Amount,Merchant\n2026-10-01,15.50,Whole Foods\n2026-10-02,50.00,Chevron"
        parsed = parse_csv(csv)
        assert len(parsed) == 3
        assert parsed[0] == ["Date", "Amount", "Merchant"]
        assert parsed[1] == ["2026-10-01", "15.50", "Whole Foods"]
        assert parsed[2] == ["2026-10-02", "50.00", "Chevron"]

    def test_quoted_commas_do_not_split(self):
        csv = 'Date,Amount,Merchant\n2026-10-01,24.99,"Coffee, Tea & Spice"'
        parsed = parse_csv(csv)
        assert len(parsed) == 2
        assert parsed[1][2] == "Coffee, Tea & Spice"

    def test_escaped_quotes_inside_quotes(self):
        csv = 'Date,Amount,Merchant\n2026-10-01,9.99,"The ""Best"" Burger"'
        parsed = parse_csv(csv)
        assert len(parsed) == 2
        assert parsed[1][2] == 'The "Best" Burger'

    def test_crlf_and_empty_row_skipping(self):
        csv = "A,B\r\n1,2\r\n\r\n3,4\n"
        parsed = parse_csv(csv)
        assert parsed == [["A", "B"], ["1", "2"], ["3", "4"]]

    def test_trailing_field_without_newline(self):
        assert parse_csv("A,B\n1,2\n3") == [["A", "B"], ["1", "2"], ["3"]]


class TestEscapeCsvField:
    def test_formula_injection_neutralized(self):
        assert escape_csv_field("=SUM(A1:A10)") == '"\'=SUM(A1:A10)"'
        assert escape_csv_field("+12345") == '"\'+12345"'
        assert escape_csv_field("-500") == '"\'-500"'
        assert escape_csv_field("@cmd") == '"\'@cmd"'

    def test_plain_fields_quoted(self):
        assert escape_csv_field("2026-10-01") == '"2026-10-01"'
        assert escape_csv_field(15.5) == '"15.5"'
        assert escape_csv_field(None) == '""'

    def test_embedded_quotes_escaped(self):
        assert escape_csv_field('He said "hi"') == '"He said ""hi"""'
