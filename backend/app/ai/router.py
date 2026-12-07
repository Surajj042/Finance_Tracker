"""Multi-provider task router, circuit breaker, fallback chain, and usage logger."""

import asyncio
import contextvars
import logging
import random
import time
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import func, select

from app.ai.privacy import is_local_base_url
from app.ai.providers.base import (
    AIProvider,
    NormalizedAIError,
    NormalizedUsage,
    TaskId,
    catalog_models_for_provider,
    load_catalog,
)
from app.ai.providers.registry import build_provider, list_provider_ids
from app.core.config import get_settings
from app.core.crypto import decrypt_secret, extract_last4
from app.core.database import ReadonlySessionLocal, SessionLocal
from app.models import AiProviderConfig, AiUsageLog, AiUserSettings, Profile
from app.utils.naive import utcnow

logger = logging.getLogger("finspace.ai")

# Context vars propagate (user_id, task) into client.py without changing feature signatures.
_CURRENT_USER_ID: contextvars.ContextVar[UUID | None] = contextvars.ContextVar(
    "ai_current_user_id", default=None
)
_CURRENT_TASK: contextvars.ContextVar[TaskId] = contextvars.ContextVar(
    "ai_current_task", default="insights"
)
_LAST_ROUTED_MODEL: contextvars.ContextVar[str | None] = contextvars.ContextVar(
    "ai_last_routed_model", default=None
)


def get_last_routed_model() -> str | None:
    return _LAST_ROUTED_MODEL.get()


@contextmanager
def ai_execution_scope(user_id: UUID | str | None, task: TaskId):
    uid: UUID | None = None
    if user_id is not None:
        try:
            uid = user_id if isinstance(user_id, UUID) else UUID(str(user_id))
        except (ValueError, TypeError):
            uid = None
    tok_u = _CURRENT_USER_ID.set(uid)
    tok_t = _CURRENT_TASK.set(task)
    try:
        yield
    finally:
        _CURRENT_USER_ID.reset(tok_u)
        _CURRENT_TASK.reset(tok_t)


def get_active_scope() -> tuple[UUID | None, TaskId]:
    return _CURRENT_USER_ID.get(), _CURRENT_TASK.get()


# ---------- Circuit Breaker ----------

_CB_THRESHOLD = 3
_CB_COOLDOWN_SECONDS = 60.0
# Key: (user_key, provider_id) -> (consecutive_failures, opened_until_monotonic)
_CIRCUITS: dict[tuple[str, str], tuple[int, float]] = {}


def is_circuit_open(user_id: UUID | None, provider_id: str) -> bool:
    key = (str(user_id or "global"), provider_id)
    state = _CIRCUITS.get(key)
    if not state:
        return False
    _fails, opened_until = state
    if opened_until <= 0:
        return False
    if time.monotonic() >= opened_until:
        _CIRCUITS.pop(key, None)
        return False
    return True


def record_provider_success(user_id: UUID | None, provider_id: str) -> None:
    _CIRCUITS.pop((str(user_id or "global"), provider_id), None)


def record_provider_failure(user_id: UUID | None, provider_id: str, *, transient: bool = True) -> None:
    if not transient:
        return
    k = (str(user_id or "global"), provider_id)
    fails, _opened = _CIRCUITS.get(k, (0, 0.0))
    fails += 1
    opened_until = (time.monotonic() + _CB_COOLDOWN_SECONDS) if fails >= _CB_THRESHOLD else 0.0
    _CIRCUITS[k] = (fails, opened_until)


def reset_circuits() -> None:
    _CIRCUITS.clear()


# ---------- Env Credential Discovery ----------

@dataclass
class ResolvedProviderCreds:
    provider_id: str
    is_enabled: bool
    api_key: str | None
    key_source: str  # "user" | "env" | "none"
    key_last4: str | None
    base_url: str | None
    preset: str | None = None


def env_provider_defaults(*, include_env_keys: bool | None = None) -> dict[str, ResolvedProviderCreds]:
    """Discover provider defaults; shared host env keys are opt-in (BYOK by default)."""
    s = get_settings()
    cat = load_catalog()["providers"]
    out: dict[str, ResolvedProviderCreds] = {}
    allow_env = s.ai_allow_shared_env_keys if include_env_keys is None else include_env_keys

    if not allow_env:
        for pid in list_provider_ids():
            default_url = (
                s.ollama_base_url if pid == "ollama" else cat.get(pid, {}).get("defaultBaseUrl")
            )
            out[pid] = ResolvedProviderCreds(
                provider_id=pid,
                is_enabled=False,
                api_key=None,
                key_source="none",
                key_last4=None,
                base_url=default_url,
            )
        return out

    base_lower = (s.ai_base_url or "").lower()
    ai_key = (s.ai_api_key or "").strip() or None

    # Auto-attribute generic AI_API_KEY + AI_BASE_URL to matching provider
    inferred_openai_key = s.openai_api_key or (
        ai_key if "api.openai.com" in base_lower else None
    )
    inferred_gemini_key = s.gemini_api_key or (
        ai_key if "generativelanguage.googleapis.com" in base_lower else None
    )
    inferred_compat_key = s.openai_compat_api_key or (
        ai_key
        if ai_key
        and "api.openai.com" not in base_lower
        and "generativelanguage.googleapis.com" not in base_lower
        and not is_local_base_url(s.ai_base_url)
        else None
    )
    inferred_compat_url = s.openai_compat_base_url or (
        s.ai_base_url if inferred_compat_key else cat["openai_compat"]["defaultBaseUrl"]
    )
    inferred_ollama_url = (
        s.ai_base_url if is_local_base_url(s.ai_base_url) else s.ollama_base_url
    )

    mapping = {
        "openai": (inferred_openai_key, cat["openai"]["defaultBaseUrl"], bool(inferred_openai_key)),
        "anthropic": (
            s.anthropic_api_key,
            cat["anthropic"]["defaultBaseUrl"],
            bool(s.anthropic_api_key),
        ),
        "gemini": (inferred_gemini_key, cat["gemini"]["defaultBaseUrl"], bool(inferred_gemini_key)),
        "openai_compat": (inferred_compat_key, inferred_compat_url, bool(inferred_compat_key)),
        "ollama": (
            ai_key if is_local_base_url(s.ai_base_url) else None,
            inferred_ollama_url,
            is_local_base_url(s.ai_base_url),
        ),
    }
    for pid in list_provider_ids():
        key, burl, enabled = mapping.get(pid, (None, None, False))
        out[pid] = ResolvedProviderCreds(
            provider_id=pid,
            is_enabled=enabled,
            api_key=key,
            key_source="env" if key else "none",
            key_last4=extract_last4(key),
            base_url=burl,
        )
    return out


def any_env_provider_configured() -> bool:
    return any(c.is_enabled for c in env_provider_defaults().values())


# ---------- Runtime Resolution ----------

@dataclass
class RuntimeRoutingPlan:
    ai_enabled: bool
    privacy_mode: bool
    redact_pii: bool
    local_only: bool
    allow_redacted_in_privacy_mode: bool
    debug_redacted_logs: bool
    monthly_budget_usd: float | None
    monthly_spent_usd: float
    candidates: list[tuple[AIProvider, str]]  # [(provider_instance, model_id), ...]


def _model_supports_task(provider_id: str, model_id: str, task: TaskId) -> bool:
    cat = load_catalog()
    task_spec = next((t for t in cat["tasks"] if t["id"] == task), None)
    if not task_spec:
        return True
    req_caps: list[str] = task_spec.get("requiredCapabilities", [])
    models = catalog_models_for_provider(provider_id)
    info = next((m for m in models if m.id == model_id), None)
    if info is None:
        # Unknown dynamic/custom model: check provider-level capabilities
        p_cls_caps = build_provider(provider_id, api_key="x").capabilities
        return all(bool(getattr(p_cls_caps, cap, True)) for cap in req_caps)
    return all(bool(getattr(info.capabilities, cap, False)) for cap in req_caps)


def _default_model_for_task(provider_id: str, task: TaskId) -> str | None:
    cat = load_catalog()
    p_meta = cat.get("providers", {}).get(provider_id, {})
    defaults = p_meta.get("taskDefaults", {})
    if task in defaults:
        return defaults[task]
    # Fallback to env settings if matching provider
    s = get_settings()
    if task == "embeddings" and provider_id in ("openai", "gemini"):
        return s.ai_embedding_model
    models = catalog_models_for_provider(provider_id)
    for m in models:
        if _model_supports_task(provider_id, m.id, task):
            return m.id
    return None


async def build_runtime_plan(
    user_id: UUID | None, task: TaskId
) -> RuntimeRoutingPlan:
    cat = load_catalog()
    creds_map = env_provider_defaults()
    ai_on = True
    default_provider: str | None = None
    redact_pii = True
    local_only = False
    allow_redacted_priv = False
    debug_logs = False
    monthly_cap: float | None = None
    monthly_spent = 0.0
    privacy_mode = False
    task_routes: dict[str, Any] = {}
    fallback_order: list[str] = list(cat.get("defaultFallbackOrder", list_provider_ids()))

    if user_id is not None:
        try:
            async with ReadonlySessionLocal() as session:
                u_settings = (
                    await session.execute(
                        select(AiUserSettings).where(AiUserSettings.user_id == user_id)
                    )
                ).scalar_one_or_none()
                p_configs = (
                    (
                        await session.execute(
                            select(AiProviderConfig).where(AiProviderConfig.user_id == user_id)
                        )
                    )
                    .scalars()
                    .all()
                )
                prof_prefs = (
                    await session.execute(
                        select(Profile.preferences).where(Profile.id == user_id)
                    )
                ).scalar_one_or_none()

                if isinstance(prof_prefs, dict):
                    priv = prof_prefs.get("privacy")
                    if isinstance(priv, dict):
                        privacy_mode = bool(priv.get("privacyMask") or priv.get("privacy_mask"))
                    else:
                        privacy_mode = bool(prof_prefs.get("privacyMask"))

                if u_settings is not None:
                    ai_on = bool(u_settings.ai_enabled)
                    default_provider = u_settings.default_provider
                    redact_pii = bool(u_settings.redact_pii)
                    local_only = bool(u_settings.local_only)
                    allow_redacted_priv = bool(u_settings.allow_redacted_in_privacy_mode)
                    debug_logs = bool(u_settings.debug_redacted_logs)
                    monthly_cap = u_settings.monthly_budget_usd
                    if isinstance(u_settings.task_routes, dict):
                        task_routes = u_settings.task_routes
                    if isinstance(u_settings.fallback_order, list) and u_settings.fallback_order:
                        fallback_order = [str(x) for x in u_settings.fallback_order]

                for cfg in p_configs:
                    pid = cfg.provider_id
                    if pid not in creds_map:
                        continue
                    env_c = creds_map[pid]
                    decrypted_key: str | None = None
                    if cfg.api_key_encrypted:
                        try:
                            decrypted_key = decrypt_secret(cfg.api_key_encrypted)
                        except Exception:
                            decrypted_key = None
                    final_key = decrypted_key or env_c.api_key
                    key_src = "user" if decrypted_key else env_c.key_source
                    creds_map[pid] = ResolvedProviderCreds(
                        provider_id=pid,
                        is_enabled=bool(cfg.is_enabled),
                        api_key=final_key,
                        key_source=key_src,
                        key_last4=cfg.key_last4 or env_c.key_last4,
                        base_url=cfg.base_url or env_c.base_url,
                        preset=cfg.preset,
                    )

                if monthly_cap is not None and monthly_cap >= 0:
                    now = utcnow()
                    m_start = datetime(now.year, now.month, 1)
                    monthly_spent = float(
                        (
                            await session.execute(
                                select(func.coalesce(func.sum(AiUsageLog.estimated_cost_usd), 0.0))
                                .where(
                                    AiUsageLog.user_id == user_id,
                                    AiUsageLog.created_at >= m_start,
                                )
                            )
                        ).scalar_one()
                        or 0.0
                    )
        except Exception:
            pass

    if not ai_on:
        return RuntimeRoutingPlan(
            ai_enabled=False,
            privacy_mode=privacy_mode,
            redact_pii=redact_pii,
            local_only=local_only,
            allow_redacted_in_privacy_mode=allow_redacted_priv,
            debug_redacted_logs=debug_logs,
            monthly_budget_usd=monthly_cap,
            monthly_spent_usd=monthly_spent,
            candidates=[],
        )

    must_be_local = local_only or (privacy_mode and not allow_redacted_priv)
    budget_exhausted = monthly_cap is not None and monthly_spent >= monthly_cap

    ordered_specs: list[tuple[str, str | None]] = []
    explicit_route = task_routes.get(task)
    if isinstance(explicit_route, dict) and explicit_route.get("providerId"):
        ordered_specs.append((str(explicit_route["providerId"]), explicit_route.get("model")))
    elif default_provider:
        ordered_specs.append((default_provider, None))

    for fb_pid in fallback_order:
        if not any(pid == fb_pid for pid, _ in ordered_specs):
            ordered_specs.append((fb_pid, None))

    candidates: list[tuple[AIProvider, str]] = []
    for pid, chosen_model in ordered_specs:
        cred = creds_map.get(pid)
        if not cred or not cred.is_enabled:
            continue
        p_meta = cat["providers"].get(pid, {})
        requires_key = bool(p_meta.get("requiresKey", True))
        if requires_key and not cred.api_key and not is_local_base_url(cred.base_url):
            continue
        if is_circuit_open(user_id, pid):
            continue

        provider = build_provider(pid, api_key=cred.api_key, base_url=cred.base_url)
        if must_be_local and not provider.capabilities.is_local:
            continue
        if budget_exhausted and not provider.capabilities.is_local:
            continue

        model_id = chosen_model
        if not model_id:
            # Prefer a compatible model the user already selected for this provider on another route
            # (e.g. local Ollama `qwen2.5:3b-instruct` instead of an unpulled catalog default).
            for r_val in task_routes.values():
                if isinstance(r_val, dict) and r_val.get("providerId") == pid and r_val.get("model"):
                    cand_m = str(r_val["model"])
                    if _model_supports_task(pid, cand_m, task):
                        model_id = cand_m
                        break
        if not model_id and provider.capabilities.is_local:
            # For local servers (Ollama / LM Studio), discover an actually installed model before
            # falling back to an unpulled catalog name.
            try:
                installed = await provider.list_models()
                for m_info in installed:
                    req_caps = next(
                        (t.get("requiredCapabilities", []) for t in cat["tasks"] if t["id"] == task),
                        [],
                    )
                    if all(bool(getattr(m_info.capabilities, cap, False)) for cap in req_caps):
                        model_id = m_info.id
                        break
            except Exception:
                model_id = None
        if not model_id:
            model_id = _default_model_for_task(pid, task)
        if not model_id or not _model_supports_task(pid, model_id, task):
            continue
        candidates.append((provider, model_id))

        # If a routed preview/pro cloud model is throttled (429), try the same provider's fast
        # lite default before failing over to local/other providers.
        if chosen_model and not provider.capabilities.is_local:
            lite_model = p_meta.get("taskDefaults", {}).get("categorization")
            if lite_model and lite_model != model_id and _model_supports_task(pid, lite_model, task):
                candidates.append((provider, lite_model))

    return RuntimeRoutingPlan(
        ai_enabled=True,
        privacy_mode=privacy_mode,
        redact_pii=redact_pii,
        local_only=local_only,
        allow_redacted_in_privacy_mode=allow_redacted_priv,
        debug_redacted_logs=debug_logs,
        monthly_budget_usd=monthly_cap,
        monthly_spent_usd=monthly_spent,
        candidates=candidates,
    )


# ---------- Usage & Observability Logging ----------

async def log_ai_usage(
    *,
    user_id: UUID | None,
    task: str,
    provider_id: str,
    model: str,
    usage: NormalizedUsage | None = None,
    latency_ms: float = 0.0,
    cache_hit: bool = False,
    fallback_used: bool = False,
    error_type: str | None = None,
    debug_redacted: bool = False,
) -> None:
    if debug_redacted:
        logger.info(
            "ai_call task=%s provider=%s model=%s latency_ms=%.1f in_tok=%d out_tok=%d "
            "cached_tok=%d cost_usd=%.6f cache_hit=%s fallback=%s error=%s",
            task,
            provider_id,
            model,
            latency_ms,
            usage.input_tokens if usage else 0,
            usage.output_tokens if usage else 0,
            usage.cached_tokens if usage else 0,
            usage.estimated_cost_usd if usage else 0.0,
            cache_hit,
            fallback_used,
            error_type,
        )
    if user_id is None:
        return
    try:
        async with SessionLocal() as session:
            session.add(
                AiUsageLog(
                    user_id=user_id,
                    task=task,
                    provider_id=provider_id,
                    model=model,
                    input_tokens=usage.input_tokens if usage else 0,
                    output_tokens=usage.output_tokens if usage else 0,
                    cached_tokens=usage.cached_tokens if usage else 0,
                    estimated_cost_usd=usage.estimated_cost_usd if usage else 0.0,
                    latency_ms=round(latency_ms, 2),
                    cache_hit=cache_hit,
                    fallback_used=fallback_used,
                    error_type=error_type,
                )
            )
            await session.commit()
    except Exception:
        pass


async def execute_routed[ResultT](
    task: TaskId,
    runner: Callable[[AIProvider, str], Awaitable[tuple[ResultT, NormalizedUsage]]],
    *,
    user_id: UUID | None = None,
    explicit_model: str | None = None,
) -> ResultT:
    """Execute an AI operation across the ordered fallback chain with circuit-breaking
    and per-attempt observability logging."""
    scope_uid, scope_task = get_active_scope()
    uid = user_id or scope_uid
    effective_task: TaskId = task or scope_task
    plan = await build_runtime_plan(uid, effective_task)

    if not plan.candidates:
        raise NormalizedAIError(
            "unavailable",
            "No eligible AI provider is enabled or allowed under current privacy/budget settings",
        )

    last_err: Exception | None = None
    for idx, (provider, routed_model) in enumerate(plan.candidates):
        model_to_use = explicit_model if (idx == 0 and explicit_model) else routed_model
        fallback_used = idx > 0
        t0 = time.perf_counter()
        try:
            attempt = 0
            while True:
                try:
                    result, usage = await runner(provider, model_to_use)
                    break
                except NormalizedAIError as retry_exc:
                    attempt += 1
                    if not retry_exc.retryable or attempt >= 2:
                        raise
                    await asyncio.sleep(0.15 * (2 ** (attempt - 1)) + random.uniform(0.02, 0.12))
            elapsed_ms = (time.perf_counter() - t0) * 1000
            _LAST_ROUTED_MODEL.set(f"{provider.id}/{model_to_use}")
            record_provider_success(uid, provider.id)
            await log_ai_usage(
                user_id=uid,
                task=effective_task,
                provider_id=provider.id,
                model=model_to_use,
                usage=usage,
                latency_ms=elapsed_ms,
                cache_hit=False,
                fallback_used=fallback_used,
                error_type=None,
                debug_redacted=plan.debug_redacted_logs,
            )
            return result
        except NormalizedAIError as exc:
            elapsed_ms = (time.perf_counter() - t0) * 1000
            record_provider_failure(uid, provider.id, transient=exc.retryable)
            await log_ai_usage(
                user_id=uid,
                task=effective_task,
                provider_id=provider.id,
                model=model_to_use,
                usage=None,
                latency_ms=elapsed_ms,
                cache_hit=False,
                fallback_used=fallback_used,
                error_type=exc.kind,
                debug_redacted=plan.debug_redacted_logs,
            )
            last_err = exc
        except Exception as exc:
            elapsed_ms = (time.perf_counter() - t0) * 1000
            record_provider_failure(uid, provider.id, transient=True)
            await log_ai_usage(
                user_id=uid,
                task=effective_task,
                provider_id=provider.id,
                model=model_to_use,
                usage=None,
                latency_ms=elapsed_ms,
                cache_hit=False,
                fallback_used=fallback_used,
                error_type="unavailable",
                debug_redacted=plan.debug_redacted_logs,
            )
            last_err = exc

    if isinstance(last_err, NormalizedAIError):
        raise last_err
    raise NormalizedAIError("unavailable", f"All configured AI providers failed: {last_err}")


async def stream_routed(
    task: TaskId,
    messages: list[dict[str, Any]],
    *,
    user_id: UUID | None = None,
    temperature: float = 0.3,
    max_tokens: int = 500,
    timeout: float = 30.0,
) -> AsyncIterator[str]:
    from app.ai.providers.base import TextRequest

    scope_uid, _ = get_active_scope()
    uid = user_id or scope_uid
    plan = await build_runtime_plan(uid, task)
    if not plan.candidates:
        raise NormalizedAIError("unavailable", "No eligible AI provider configured for streaming")

    last_err: Exception | None = None
    for idx, (provider, model_id) in enumerate(plan.candidates):
        t0 = time.perf_counter()
        try:
            final_usage = NormalizedUsage()
            async for chunk in provider.stream(
                TextRequest(
                    messages=messages,
                    model=model_id,
                    temperature=temperature,
                    max_tokens=max_tokens,
                    timeout=timeout,
                )
            ):
                if chunk.usage:
                    final_usage = chunk.usage
                if chunk.delta:
                    yield chunk.delta
            record_provider_success(uid, provider.id)
            await log_ai_usage(
                user_id=uid,
                task=task,
                provider_id=provider.id,
                model=model_id,
                usage=final_usage,
                latency_ms=(time.perf_counter() - t0) * 1000,
                fallback_used=idx > 0,
                debug_redacted=plan.debug_redacted_logs,
            )
            return
        except Exception as exc:
            err_kind = exc.kind if isinstance(exc, NormalizedAIError) else "unavailable"
            record_provider_failure(uid, provider.id, transient=True)
            await log_ai_usage(
                user_id=uid,
                task=task,
                provider_id=provider.id,
                model=model_id,
                latency_ms=(time.perf_counter() - t0) * 1000,
                fallback_used=idx > 0,
                error_type=err_kind,
                debug_redacted=plan.debug_redacted_logs,
            )
            last_err = exc

    if isinstance(last_err, NormalizedAIError):
        raise last_err
    raise NormalizedAIError("unavailable", f"Streaming failed across providers: {last_err}")
