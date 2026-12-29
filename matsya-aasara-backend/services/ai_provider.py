import os
import time
import requests
from google import genai
from google.genai import errors as genai_errors
from google.genai import types as genai_types


class ProviderUnavailableError(Exception):
    """Raised when an AI provider is unconfigured or quota-exhausted."""

    def __init__(self, provider: str, reason: str, status_code: int | None = None):
        super().__init__(reason)
        self.provider = provider
        self.reason = reason
        self.status_code = status_code


class AllProvidersUnavailableError(Exception):
    """Raised when all configured LLM providers are unavailable or quota-exhausted."""

    def __init__(self, details: dict):
        super().__init__("All configured AI providers are currently unavailable.")
        self.details = details


# Circuit-breaker state per provider: {provider: {"until": float, "reason": str, "status_code": int | None}}
_PROVIDER_COOLDOWN: dict[str, dict] = {}


def _is_in_cooldown(provider: str) -> tuple[bool, str | None]:
    state = _PROVIDER_COOLDOWN.get(provider)
    if not state:
        return False, None
    if time.time() < state["until"]:
        return True, state["reason"]
    _PROVIDER_COOLDOWN.pop(provider, None)
    return False, None


def _set_cooldown(provider: str, seconds: int, reason: str, status_code: int | None = None):
    _PROVIDER_COOLDOWN[provider] = {
        "until": time.time() + seconds,
        "reason": reason,
        "status_code": status_code,
    }


def clear_provider_cooldowns():
    """Helper for testing or manual reset."""
    _PROVIDER_COOLDOWN.clear()


def get_providers_status() -> dict:
    gemini_key = bool(os.getenv("GEMINI_API_KEY", "").strip())
    groq_key = bool(os.getenv("GROQ_API_KEY", "").strip())
    preferred = os.getenv("AI_PROVIDER", "auto").strip().lower()

    status = {}
    for name, configured in [("gemini", gemini_key), ("groq", groq_key)]:
        cooling, reason = _is_in_cooldown(name)
        status[name] = {
            "configured": configured,
            "available": configured and not cooling,
            "cooldown_reason": reason if cooling else None,
        }

    return {
        "preferred": preferred,
        "providers": status,
        "any_available": any(v["available"] for v in status.values()),
    }


def _call_gemini(system_instruction: str, messages: list[dict], max_tokens: int = 750) -> str:
    key = os.getenv("GEMINI_API_KEY", "").strip()
    if not key:
        raise ProviderUnavailableError("gemini", "GEMINI_API_KEY is not configured")

    cooling, reason = _is_in_cooldown("gemini")
    if cooling:
        raise ProviderUnavailableError("gemini", reason or "Gemini quota cooldown active", 429)

    model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash"
    client = genai.Client(
        api_key=key,
        http_options=genai_types.HttpOptions(timeout=18000),
    )

    contents = []
    for item in messages:
        role = "model" if item.get("role") == "assistant" else "user"
        contents.append(
            genai_types.Content(
                role=role,
                parts=[genai_types.Part.from_text(text=str(item.get("content", "")))],
            )
        )

    try:
        response = client.models.generate_content(
            model=model,
            contents=contents,
            config=genai_types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=0.3,
                max_output_tokens=max_tokens,
            ),
        )
        text = (response.text or "").strip()
        if not text:
            raise ProviderUnavailableError("gemini", "Gemini returned an empty response")
        return text
    except genai_errors.APIError as exc:
        code = getattr(exc, "code", None)
        msg = str(exc)
        low = msg.lower()
        if code == 429 or "429" in low or "resource_exhausted" in low or "quota" in low:
            # Avoid repeated retries when quota is exhausted
            cooldown_sec = 900 if ("day" in low or "daily" in low or "quota" in low) else 60
            _set_cooldown("gemini", cooldown_sec, "Gemini API quota/rate limit reached (HTTP 429)", 429)
            raise ProviderUnavailableError("gemini", "Gemini API quota/rate limit reached (HTTP 429)", 429) from exc
        raise ProviderUnavailableError("gemini", f"Gemini API error: {code or 'unavailable'}", code) from exc
    except Exception as exc:
        low = str(exc).lower()
        if "429" in low or "quota" in low or "resource_exhausted" in low:
            _set_cooldown("gemini", 900, "Gemini API quota/rate limit reached (HTTP 429)", 429)
            raise ProviderUnavailableError("gemini", "Gemini API quota/rate limit reached (HTTP 429)", 429) from exc
        raise ProviderUnavailableError("gemini", "Gemini service temporarily unavailable") from exc


def _call_groq(system_instruction: str, messages: list[dict], max_tokens: int = 750) -> str:
    key = os.getenv("GROQ_API_KEY", "").strip()
    if not key:
        raise ProviderUnavailableError("groq", "GROQ_API_KEY is not configured")

    cooling, reason = _is_in_cooldown("groq")
    if cooling:
        raise ProviderUnavailableError("groq", reason or "Groq quota cooldown active", 429)

    model = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile").strip() or "llama-3.3-70b-versatile"
    payload_messages = [{"role": "system", "content": system_instruction}]
    for item in messages:
        role = "assistant" if item.get("role") == "assistant" else "user"
        payload_messages.append({"role": role, "content": str(item.get("content", ""))})

    try:
        resp = requests.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {key}",
                "Content-Type": "application/json",
            },
            json={
                "model": model,
                "messages": payload_messages,
                "temperature": 0.3,
                "max_tokens": max_tokens,
            },
            timeout=15,
        )
    except requests.RequestException as exc:
        raise ProviderUnavailableError("groq", "Network error reaching Groq API") from exc

    if resp.status_code == 429:
        body_low = resp.text.lower()
        # Detect RPD (requests per day) / TPD vs short RPM limit
        is_daily = "rpd" in body_low or "requests per day" in body_low or "daily" in body_low
        cooldown_sec = 3600 if is_daily else 60
        reason_msg = (
            "Groq daily request quota (RPD) exhausted (HTTP 429)"
            if is_daily
            else "Groq rate limit reached (HTTP 429)"
        )
        _set_cooldown("groq", cooldown_sec, reason_msg, 429)
        raise ProviderUnavailableError("groq", reason_msg, 429)

    if resp.status_code >= 400:
        raise ProviderUnavailableError("groq", f"Groq API error (HTTP {resp.status_code})", resp.status_code)

    data = resp.json()
    choices = data.get("choices") or []
    text = (choices[0].get("message", {}).get("content", "") if choices else "").strip()
    if not text:
        raise ProviderUnavailableError("groq", "Groq returned an empty response")
    return text


def generate_chat_response(system_instruction: str, messages: list[dict], max_tokens: int = 750) -> tuple[str, str]:
    """
    Generate a response using configured LLM providers with 429 circuit-breaker
    and automatic fallback between providers.
    Returns (response_text, provider_used).
    """
    preferred = os.getenv("AI_PROVIDER", "auto").strip().lower()
    if preferred == "groq":
        order = ["groq", "gemini"]
    elif preferred == "gemini":
        order = ["gemini", "groq"]
    else:
        # Auto: prefer Gemini if configured, fallback to Groq (or vice versa)
        order = ["gemini", "groq"]

    errors: dict[str, str] = {}
    for provider in order:
        try:
            if provider == "gemini":
                return _call_gemini(system_instruction, messages, max_tokens=max_tokens), "gemini"
            if provider == "groq":
                return _call_groq(system_instruction, messages, max_tokens=max_tokens), "groq"
        except ProviderUnavailableError as exc:
            errors[provider] = exc.reason
            continue

    raise AllProvidersUnavailableError(errors)
