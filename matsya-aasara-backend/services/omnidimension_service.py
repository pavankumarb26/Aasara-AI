"""Server-side OmniDimension dispatch with a no-network mock default."""

import os
from urllib.parse import urlencode, urlparse, urlunparse, parse_qsl
from uuid import uuid4

import requests


class OmniDimensionError(Exception):
    pass


def _truthy(value):
    return str(value or "").strip().lower() in {"1", "true", "yes", "on"}


def config_status():
    enabled = _truthy(os.getenv("OMNIDIM_ENABLED", "false"))
    mock_mode = _truthy(os.getenv("OMNIDIM_MOCK_MODE", "true"))
    api_key_configured = bool(os.getenv("OMNIDIM_API_KEY", "").strip())
    agent_id = os.getenv("OMNIDIM_AGENT_ID", "").strip()
    agent_id_configured = bool(agent_id)
    webhook_url_configured = bool(os.getenv("OMNIDIM_WEBHOOK_URL", "").strip())
    webhook_token_configured = bool(os.getenv("OMNIDIM_WEBHOOK_TOKEN", "").strip())
    return {
        "enabled": enabled,
        "mock_mode": mock_mode,
        "api_key_configured": api_key_configured,
        "agent_id_configured": agent_id_configured,
        "agent_id": agent_id or None,
        "webhook_url_configured": webhook_url_configured,
        "webhook_token_configured": webhook_token_configured,
        "live_ready": (
            enabled
            and api_key_configured
            and agent_id_configured
            and webhook_url_configured
            and webhook_token_configured
        ),
    }


def build_webhook_url():
    base_url = os.getenv("OMNIDIM_WEBHOOK_URL", "").strip()
    token = os.getenv("OMNIDIM_WEBHOOK_TOKEN", "").strip()
    if not base_url or not token:
        raise OmniDimensionError("Set OMNIDIM_WEBHOOK_URL and OMNIDIM_WEBHOOK_TOKEN before dispatching live calls.")
    parsed = urlparse(base_url)
    if parsed.scheme != "https" or not parsed.netloc:
        raise OmniDimensionError("OMNIDIM_WEBHOOK_URL must be a public HTTPS URL.")
    query = dict(parse_qsl(parsed.query, keep_blank_values=True))
    query["key"] = token
    return urlunparse(parsed._replace(query=urlencode(query)))


def dispatch_checkin(dependent, care_call_id, questions):
    """Dispatch one consented check-in, or produce a clearly marked mock result."""
    status = config_status()
    if not status["enabled"]:
        if not status["mock_mode"]:
            raise OmniDimensionError("OmniDimension calls are disabled and mock mode is off.")
        return {
            "provider": "mock",
            "status": "mocked",
            "provider_call_id": f"mock-{uuid4().hex}",
            "provider_request_id": None,
            "mock": True,
        }

    api_key = os.getenv("OMNIDIM_API_KEY", "").strip()
    agent_id = os.getenv("OMNIDIM_AGENT_ID", "").strip()
    base_url = os.getenv("OMNIDIM_BASE_URL", "https://omnidim.io/api/v1").strip().rstrip("/")
    if not api_key or not agent_id:
        raise OmniDimensionError("OMNIDIM_API_KEY and OMNIDIM_AGENT_ID are required for live dispatch.")
    try:
        agent_id = int(agent_id)
    except ValueError as exc:
        raise OmniDimensionError("OMNIDIM_AGENT_ID must be an integer.") from exc
    webhook_url = build_webhook_url()
    phone = "".join(ch for ch in dependent.parent_phone if ch.isdigit() or ch == "+")
    if not phone.startswith("+"):
        phone = "+91" + phone[-10:]

    payload = {
        "agent_id": agent_id,
        "to_number": phone,
        "call_context": {
            "user_name": dependent.full_name,
            "child_name": dependent.guardian_name,
            "relationship": dependent.relationship or "child",
            # OmniDimension documents call_context as key/value context but does
            # not define an array contract for agent variables. Send one string.
            "custom_questions": "\n".join(f"- {question}" for question in questions),
            "preferred_language": dependent.language,
        },
        "metadata": {
            "care_call_id": care_call_id,
            "dependent_id": dependent.id,
        },
        "__post_call_actions": {
            "webhook": {
                "enabled": True,
                "url": webhook_url,
                "include": ["summary", "extracted_variables", "fullConversation"],
            }
        },
    }
    try:
        response = requests.post(
            f"{base_url}/calls/dispatch",
            json=payload,
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            timeout=(5, 20),
        )
    except requests.RequestException as exc:
        raise OmniDimensionError(f"OmniDimension request failed: {type(exc).__name__}.") from exc
    try:
        data = response.json()
    except ValueError:
        data = {}
    if response.status_code < 200 or response.status_code >= 300 or data.get("success") is False:
        provider_message = str(data.get("detail") or data.get("message") or f"HTTP {response.status_code}")[:240]
        raise OmniDimensionError(f"OmniDimension rejected the dispatch: {provider_message}")
    if data.get("status") != "dispatched" or data.get("requestId") is None:
        raise OmniDimensionError("OmniDimension returned an unexpected dispatch response.")
    return {
        "provider": "omnidimension",
        "status": "dispatched",
        "provider_call_id": None,
        "provider_request_id": str(data["requestId"]),
        "mock": False,
    }
