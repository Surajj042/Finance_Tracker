"""Unit tests for privacy preferences validation & deep-merge behavior."""

from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.schemas.profile import ProfilePreferencesPatchIn
from app.services import profile_service


def test_profile_preferences_validates_privacy_fields():
    parsed = ProfilePreferencesPatchIn.model_validate(
        {
            "preferences": {
                "privacy": {
                    "privacyMask": True,
                    "startInPrivacyMode": True,
                    "inactivityMinutes": 10,
                    "peekOnHold": False,
                    "blurCharts": True,
                }
            }
        }
    )
    assert parsed.preferences["privacy"] == {
        "privacyMask": True,
        "startInPrivacyMode": True,
        "inactivityMinutes": 10,
        "peekOnHold": False,
        "blurCharts": True,
    }


def test_profile_preferences_rejects_out_of_range_inactivity():
    with pytest.raises(ValidationError):
        ProfilePreferencesPatchIn.model_validate(
            {"preferences": {"privacy": {"inactivityMinutes": -1}}}
        )
    with pytest.raises(ValidationError):
        ProfilePreferencesPatchIn.model_validate(
            {"preferences": {"privacy": {"inactivityMinutes": 999}}}
        )


@pytest.mark.asyncio
async def test_update_preferences_deep_merges_privacy():
    uid = uuid4()
    existing_profile = SimpleNamespace(
        id=uid,
        preferences={
            "privacy": {
                "privacyMask": False,
                "startInPrivacyMode": True,
                "inactivityMinutes": 15,
                "peekOnHold": True,
                "blurCharts": False,
                "telemetry": True,
            }
        },
    )

    result_obj = MagicMock()
    result_obj.scalar_one_or_none.return_value = existing_profile

    session = MagicMock()
    session.execute = AsyncMock(return_value=result_obj)
    begin_cm = MagicMock()
    begin_cm.__aenter__ = AsyncMock(return_value=None)
    begin_cm.__aexit__ = AsyncMock(return_value=False)
    session.begin.return_value = begin_cm

    updated = await profile_service.update_preferences(
        session, uid, {"privacy": {"privacyMask": True}}
    )
    assert updated["privacy"] == {
        "privacyMask": True,
        "startInPrivacyMode": True,
        "inactivityMinutes": 15,
        "peekOnHold": True,
        "blurCharts": False,
        "telemetry": True,
    }
