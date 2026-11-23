"""AI Finance & Expense Intelligence layer.

Service modules (client, ocr, categorizer, anomaly, forecasting, reports,
rag) behind the same service-layer pattern as app/services/ (rules.md §9.6).
LLMs here only extract, classify, and narrate — every total, average, z-score,
and forecast is computed deterministically in SQL or Python.
"""
