"""AI Settings, BYOK secret storage, health-check testing, and 30-day usage analytics."""

from datetime import datetime, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.providers.base import catalog_models_for_provider, load_catalog
from app.ai.providers.registry import build_provider, list_provider_ids
from app.ai.router import env_provider_defaults, record_provider_success
from app.core.cache import app_cache
from app.core.crypto import decrypt_secret, encrypt_secret, extract_last4, format_masked_key
from app.core.errors import ValidationError
from app.models import AiProviderConfig, AiUsageLog, AiUserSettings, Profile
from app.utils.naive import utcnow


def _serialize_model_info(m) -> dict[str, Any]:
    return {
        "id": m.id,
        "name": m.name,
        "providerId": m.provider_id,
        "maxContext": m.capabilities.max_context,
        "inputCostPer1M": m.input_cost_per_1m,
        "outputCostPer1M": m.output_cost_per_1m,
        "cachedInputCostPer1M": m.cached_input_cost_per_1m,
        "embeddingDimensions": m.embedding_dimensions,
        "capabilities": {
            "structured": m.capabilities.structured,
            "tools": m.capabilities.tools,
            "vision": m.capabilities.vision,
            "embeddings": m.capabilities.embeddings,
            "streaming": m.capabilities.streaming,
            "isLocal": m.capabilities.is_local,
        },
    }


def validate_task_routes(task_routes: dict[str, Any]) -> list[dict[str, str]]:
    """Validate capability compatibility for every user-configured task route.
    Blocks saving a model lacking vision for `ocr` or embeddings for `embeddings`,
    and returns structured warnings for UI display."""
    cat = load_catalog()
    tasks_by_id = {t["id"]: t for t in cat["tasks"]}
    warnings: list[dict[str, str]] = []

    for task_id, route in (task_routes or {}).items():
        if task_id not in tasks_by_id or not isinstance(route, dict):
            continue
        pid = route.get("providerId")
        mid = route.get("model")
        if not pid or not mid:
            continue
        if pid not in list_provider_ids():
            raise ValidationError(f"Unknown AI provider '{pid}' for task '{task_id}'")
        models = catalog_models_for_provider(pid)
        m_info = next((m for m in models if m.id == mid), None)
        if m_info is None:
            continue  # Custom or dynamically discovered model
        req_caps = tasks_by_id[task_id].get("requiredCapabilities", [])
        missing = [cap for cap in req_caps if not getattr(m_info.capabilities, cap, False)]
        if "vision" in missing and task_id == "ocr":
            raise ValidationError(
                f"Model '{m_info.name}' does not support vision inputs required for Receipt & Bill Extraction."
            )
        if "embeddings" in missing and task_id == "embeddings":
            raise ValidationError(
                f"Model '{m_info.name}' does not produce vector embeddings."
            )
        if missing:
            warnings.append(
                {
                    "task": task_id,
                    "message": (
                        f"{m_info.name} lacks {', '.join(missing)} — "
                        "FinSpace will use deterministic fallback when needed."
                    ),
                }
            )
    return warnings


async def get_ai_settings_overview(session: AsyncSession, user_id: UUID) -> dict[str, Any]:
    """Load complete AI settings, masked provider statuses, live/catalog models, and 30d usage."""
    cat = load_catalog()
    env_creds = env_provider_defaults()

    u_settings = (
        await session.execute(select(AiUserSettings).where(AiUserSettings.user_id == user_id))
    ).scalar_one_or_none()
    db_configs = {
        c.provider_id: c
        for c in (
            await session.execute(
                select(AiProviderConfig).where(AiProviderConfig.user_id == user_id)
            )
        )
        .scalars()
        .all()
    }
    prof_prefs = (
        await session.execute(select(Profile.preferences).where(Profile.id == user_id))
    ).scalar_one_or_none()

    privacy_mode_active = False
    if isinstance(prof_prefs, dict):
        priv = prof_prefs.get("privacy")
        privacy_mode_active = bool(
            priv.get("privacyMask") if isinstance(priv, dict) else prof_prefs.get("privacyMask")
        )

    providers_out: list[dict[str, Any]] = []
    for pid in list_provider_ids():
        p_meta = cat["providers"][pid]
        env_c = env_creds[pid]
        db_c = db_configs.get(pid)

        has_user_key = bool(db_c and db_c.api_key_encrypted)
        has_env_key = bool(env_c.api_key)
        last4 = (db_c.key_last4 if has_user_key else env_c.key_last4) if (has_user_key or has_env_key) else None
        is_enabled = bool(db_c.is_enabled) if db_c is not None else bool(env_c.is_enabled)
        base_url = (db_c.base_url if (db_c and db_c.base_url) else env_c.base_url) or p_meta["defaultBaseUrl"]

        # Fetch dynamic models if already cached (fast, non-blocking); otherwise serve catalog
        cached_models = app_cache.get(f"models:{pid}:{base_url}") or app_cache.get(f"models:{pid}")
        models_list = cached_models if isinstance(cached_models, list) else catalog_models_for_provider(pid)

        providers_out.append(
            {
                "id": pid,
                "displayName": p_meta["displayName"],
                "description": p_meta["description"],
                "isLocal": bool(p_meta.get("isLocal", False)),
                "requiresKey": bool(p_meta.get("requiresKey", True)),
                "supportsCustomBaseUrl": bool(p_meta.get("supportsCustomBaseUrl", False)),
                "defaultBaseUrl": p_meta["defaultBaseUrl"],
                "presets": p_meta.get("presets", []),
                "taskDefaults": p_meta.get("taskDefaults", {}),
                "isEnabled": is_enabled,
                "hasKey": has_user_key or has_env_key,
                "keySource": "user" if has_user_key else ("env" if has_env_key else "none"),
                "maskedKey": format_masked_key(last4),
                "baseUrl": base_url,
                "preset": db_c.preset if db_c else None,
                "lastHealthStatus": (
                    db_c.last_health_status
                    if db_c
                    else ("healthy" if has_env_key else "unconfigured")
                ),
                "lastHealthMessage": db_c.last_health_message if db_c else None,
                "lastCheckedAt": db_c.last_checked_at.isoformat() if (db_c and db_c.last_checked_at) else None,
                "models": [_serialize_model_info(m) for m in models_list],
            }
        )

    # Default task routes derived from first enabled provider if user hasn't customized yet
    first_enabled = next((p["id"] for p in providers_out if p["isEnabled"]), "gemini")
    default_routes: dict[str, dict[str, str]] = {}
    for t in cat["tasks"]:
        tid = t["id"]
        p_defaults = cat["providers"].get(first_enabled, {}).get("taskDefaults", {})
        if tid in p_defaults:
            default_routes[tid] = {"providerId": first_enabled, "model": p_defaults[tid]}
        else:
            # Find any provider with a default for this task (e.g. embeddings)
            for cand_pid, cand_meta in cat["providers"].items():
                if tid in cand_meta.get("taskDefaults", {}):
                    default_routes[tid] = {
                        "providerId": cand_pid,
                        "model": cand_meta["taskDefaults"][tid],
                    }
                    break

    saved_routes = (u_settings.task_routes if u_settings and isinstance(u_settings.task_routes, dict) else {})
    merged_routes = {**default_routes, **saved_routes}
    fallback_order = (
        list(u_settings.fallback_order)
        if (u_settings and isinstance(u_settings.fallback_order, list) and u_settings.fallback_order)
        else list(cat.get("defaultFallbackOrder", list_provider_ids()))
    )

    usage_summary = await get_usage_summary(session, user_id)

    return {
        "aiEnabled": bool(u_settings.ai_enabled) if u_settings is not None else True,
        "defaultProvider": u_settings.default_provider if u_settings else None,
        "redactPii": bool(u_settings.redact_pii) if u_settings is not None else True,
        "localOnly": bool(u_settings.local_only) if u_settings is not None else False,
        "allowRedactedInPrivacyMode": (
            bool(u_settings.allow_redacted_in_privacy_mode) if u_settings is not None else False
        ),
        "debugRedactedLogs": (
            bool(u_settings.debug_redacted_logs) if u_settings is not None else False
        ),
        "monthlyBudgetUsd": u_settings.monthly_budget_usd if u_settings else None,
        "privacyModeActive": privacy_mode_active,
        "tasks": cat["tasks"],
        "taskRoutes": merged_routes,
        "fallbackOrder": fallback_order,
        "routeWarnings": validate_task_routes(merged_routes),
        "providers": providers_out,
        "usage": usage_summary,
    }


async def save_ai_settings(
    session: AsyncSession, user_id: UUID, payload: dict[str, Any]
) -> dict[str, Any]:
    cat = load_catalog()
    valid_pids = set(list_provider_ids())

    task_routes = dict(payload.get("taskRoutes") or {})
    apply_all_pid = payload.get("applyProviderToAll")
    if apply_all_pid:
        if apply_all_pid not in valid_pids:
            raise ValidationError(f"Unknown provider: {apply_all_pid}")
        t_defaults = cat["providers"][apply_all_pid].get("taskDefaults", {})
        for t in cat["tasks"]:
            tid = t["id"]
            if tid in t_defaults:
                task_routes[tid] = {"providerId": apply_all_pid, "model": t_defaults[tid]}

    warnings = validate_task_routes(task_routes)

    fallback_order = [
        str(p) for p in (payload.get("fallbackOrder") or []) if str(p) in valid_pids
    ]
    for p in cat.get("defaultFallbackOrder", list_provider_ids()):
        if p not in fallback_order:
            fallback_order.append(p)

    monthly_budget = payload.get("monthlyBudgetUsd")
    if monthly_budget is not None:
        monthly_budget = float(monthly_budget)
        if monthly_budget < 0:
            raise ValidationError("Monthly budget cap cannot be negative")

    values = {
        "user_id": user_id,
        "ai_enabled": bool(payload.get("aiEnabled", True)),
        "default_provider": apply_all_pid or payload.get("defaultProvider"),
        "redact_pii": bool(payload.get("redactPii", True)),
        "local_only": bool(payload.get("localOnly", False)),
        "allow_redacted_in_privacy_mode": bool(payload.get("allowRedactedInPrivacyMode", False)),
        "debug_redacted_logs": bool(payload.get("debugRedactedLogs", False)),
        "monthly_budget_usd": monthly_budget,
        "task_routes": task_routes,
        "fallback_order": fallback_order,
        "updated_at": utcnow(),
    }

    stmt = pg_insert(AiUserSettings).values(**values)
    stmt = stmt.on_conflict_do_update(
        index_elements=["user_id"],
        set_={k: v for k, v in values.items() if k != "user_id"},
    )
    await session.execute(stmt)
    await session.commit()
    app_cache.invalidate(f"ai_ctx:{user_id}")
    app_cache.invalidate_prefix(f"forecast:{user_id}")
    return {"success": True, "warnings": warnings}


async def save_provider_config(
    session: AsyncSession,
    user_id: UUID,
    provider_id: str,
    *,
    is_enabled: bool,
    api_key: str | None = None,
    clear_api_key: bool = False,
    base_url: str | None = None,
    preset: str | None = None,
) -> dict[str, Any]:
    if provider_id not in list_provider_ids():
        raise ValidationError(f"Unknown provider: {provider_id}")

    existing = (
        await session.execute(
            select(AiProviderConfig).where(
                AiProviderConfig.user_id == user_id,
                AiProviderConfig.provider_id == provider_id,
            )
        )
    ).scalar_one_or_none()

    enc_key = existing.api_key_encrypted if existing else None
    last4 = existing.key_last4 if existing else None

    if clear_api_key:
        enc_key = None
        last4 = None
    elif api_key and api_key.strip() and not api_key.strip().startswith("••••"):
        clean_k = api_key.strip()
        enc_key = encrypt_secret(clean_k)
        last4 = extract_last4(clean_k)

    clean_url = (base_url or "").strip().rstrip("/") or None
    now = utcnow()
    row_vals = {
        "user_id": user_id,
        "provider_id": provider_id,
        "is_enabled": is_enabled,
        "api_key_encrypted": enc_key,
        "key_last4": last4,
        "base_url": clean_url,
        "preset": preset,
        "updated_at": now,
    }
    stmt = pg_insert(AiProviderConfig).values(**row_vals)
    stmt = stmt.on_conflict_do_update(
        index_elements=["user_id", "provider_id"],
        set_={k: v for k, v in row_vals.items() if k not in ("user_id", "provider_id")},
    )
    await session.execute(stmt)
    await session.commit()
    app_cache.invalidate(f"ai_ctx:{user_id}")

    env_c = env_provider_defaults()[provider_id]
    effective_last4 = last4 or env_c.key_last4
    return {
        "providerId": provider_id,
        "isEnabled": is_enabled,
        "hasKey": bool(enc_key or env_c.api_key),
        "keySource": "user" if enc_key else ("env" if env_c.api_key else "none"),
        "maskedKey": format_masked_key(effective_last4),
        "baseUrl": clean_url or env_c.base_url,
    }


async def test_provider_connection(
    session: AsyncSession,
    user_id: UUID,
    provider_id: str,
    *,
    unsaved_api_key: str | None = None,
    unsaved_base_url: str | None = None,
) -> dict[str, Any]:
    if provider_id not in list_provider_ids():
        raise ValidationError(f"Unknown provider: {provider_id}")

    env_c = env_provider_defaults()[provider_id]
    db_c = (
        await session.execute(
            select(AiProviderConfig).where(
                AiProviderConfig.user_id == user_id,
                AiProviderConfig.provider_id == provider_id,
            )
        )
    ).scalar_one_or_none()

    resolved_key = env_c.api_key
    if db_c and db_c.api_key_encrypted:
        try:
            resolved_key = decrypt_secret(db_c.api_key_encrypted)
        except Exception:
            resolved_key = None
    if unsaved_api_key and unsaved_api_key.strip() and not unsaved_api_key.strip().startswith("••••"):
        resolved_key = unsaved_api_key.strip()

    resolved_url = (
        (unsaved_base_url or "").strip().rstrip("/")
        or (db_c.base_url if db_c else None)
        or env_c.base_url
    )

    provider = build_provider(provider_id, api_key=resolved_key, base_url=resolved_url)
    health = await provider.health_check()
    models = await provider.list_models() if health.ok else catalog_models_for_provider(provider_id)

    if health.ok:
        record_provider_success(user_id, provider_id)

    now = utcnow()
    if db_c is not None:
        db_c.last_health_status = health.status
        db_c.last_health_message = health.message
        db_c.last_checked_at = now
        db_c.updated_at = now
        await session.commit()

    return {
        "ok": health.ok,
        "providerId": provider_id,
        "status": health.status,
        "message": health.message,
        "latencyMs": health.latency_ms,
        "modelsCount": health.models_count or len(models),
        "models": [_serialize_model_info(m) for m in models],
    }


async def get_usage_summary(session: AsyncSession, user_id: UUID) -> dict[str, Any]:
    """Aggregate last 30 days & current-month token and USD cost usage per provider and task."""
    now = utcnow()
    since_30d = now - timedelta(days=30)
    month_start = datetime(now.year, now.month, 1)

    by_provider_rows = (
        await session.execute(
            select(
                AiUsageLog.provider_id,
                func.count(),
                func.coalesce(func.sum(AiUsageLog.input_tokens), 0),
                func.coalesce(func.sum(AiUsageLog.output_tokens), 0),
                func.coalesce(func.sum(AiUsageLog.cached_tokens), 0),
                func.coalesce(func.sum(AiUsageLog.estimated_cost_usd), 0.0),
                func.coalesce(func.avg(AiUsageLog.latency_ms), 0.0),
                func.count().filter(AiUsageLog.error_type.isnot(None)),
            )
            .where(AiUsageLog.user_id == user_id, AiUsageLog.created_at >= since_30d)
            .group_by(AiUsageLog.provider_id)
        )
    ).all()

    by_task_rows = (
        await session.execute(
            select(
                AiUsageLog.task,
                func.count(),
                func.coalesce(func.sum(AiUsageLog.input_tokens + AiUsageLog.output_tokens), 0),
                func.coalesce(func.sum(AiUsageLog.estimated_cost_usd), 0.0),
                func.coalesce(func.avg(AiUsageLog.latency_ms), 0.0),
            )
            .where(AiUsageLog.user_id == user_id, AiUsageLog.created_at >= since_30d)
            .group_by(AiUsageLog.task)
        )
    ).all()

    month_spent = float(
        (
            await session.execute(
                select(func.coalesce(func.sum(AiUsageLog.estimated_cost_usd), 0.0)).where(
                    AiUsageLog.user_id == user_id, AiUsageLog.created_at >= month_start
                )
            )
        ).scalar_one()
        or 0.0
    )

    by_provider = [
        {
            "providerId": r[0],
            "calls": int(r[1] or 0),
            "inputTokens": int(r[2] or 0),
            "outputTokens": int(r[3] or 0),
            "cachedTokens": int(r[4] or 0),
            "estimatedCostUsd": round(float(r[5] or 0.0), 6),
            "avgLatencyMs": round(float(r[6] or 0.0), 1),
            "errorCount": int(r[7] or 0),
        }
        for r in by_provider_rows
    ]
    by_task = [
        {
            "task": r[0],
            "calls": int(r[1] or 0),
            "totalTokens": int(r[2] or 0),
            "estimatedCostUsd": round(float(r[3] or 0.0), 6),
            "avgLatencyMs": round(float(r[4] or 0.0), 1),
        }
        for r in by_task_rows
    ]

    total_calls = sum(p["calls"] for p in by_provider)
    total_tokens = sum(p["inputTokens"] + p["outputTokens"] for p in by_provider)
    total_cost_30d = round(sum(p["estimatedCostUsd"] for p in by_provider), 6)

    return {
        "windowDays": 30,
        "totalCalls": total_calls,
        "totalTokens": total_tokens,
        "totalEstimatedCostUsd": total_cost_30d,
        "currentMonthSpendUsd": round(month_spent, 6),
        "byProvider": by_provider,
        "byTask": by_task,
    }
