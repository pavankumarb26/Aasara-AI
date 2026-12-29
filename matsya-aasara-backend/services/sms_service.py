import os
import requests


def get_sms_provider_info():
    provider = os.getenv("SMS_PROVIDER", "none").strip().lower()
    if provider == "twilio":
        sid = os.getenv("TWILIO_ACCOUNT_SID", "").strip()
        token = os.getenv("TWILIO_AUTH_TOKEN", "").strip()
        from_num = os.getenv("TWILIO_FROM_NUMBER", "").strip()
        configured = bool(sid and token and from_num)
        return {"provider": "twilio", "configured": configured}
    if provider == "msg91":
        auth_key = os.getenv("MSG91_AUTH_KEY", "").strip()
        sender_id = os.getenv("MSG91_SENDER_ID", "").strip()
        configured = bool(auth_key and sender_id)
        return {"provider": "msg91", "configured": configured}
    return {"provider": "none", "configured": False}


def normalize_phone_e164(raw_phone: str) -> str:
    cleaned = "".join(ch for ch in str(raw_phone or "") if ch.isdigit() or ch == "+")
    if cleaned.startswith("+"):
        return cleaned
    digits = "".join(ch for ch in cleaned if ch.isdigit())
    if len(digits) == 10:
        return "+91" + digits
    if len(digits) == 12 and digits.startswith("91"):
        return "+" + digits
    return "+" + digits if digits else cleaned


def phone_match_key(raw_phone: str) -> str:
    digits = "".join(ch for ch in str(raw_phone or "") if ch.isdigit())
    return digits[-10:] if len(digits) >= 10 else digits


def _send_via_twilio(to_phone: str, body: str) -> dict:
    sid = os.getenv("TWILIO_ACCOUNT_SID", "").strip()
    token = os.getenv("TWILIO_AUTH_TOKEN", "").strip()
    from_num = os.getenv("TWILIO_FROM_NUMBER", "").strip()
    callback_url = os.getenv("TWILIO_STATUS_CALLBACK_URL", "").strip()

    if not (sid and token and from_num):
        return {
            "status": "failed",
            "provider": "twilio",
            "provider_message_id": None,
            "error_message": "Twilio credentials (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER) are missing.",
        }

    url = f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json"
    payload = {
        "To": normalize_phone_e164(to_phone),
        "From": from_num,
        "Body": body,
    }
    if callback_url:
        payload["StatusCallback"] = callback_url

    try:
        resp = requests.post(url, data=payload, auth=(sid, token), timeout=15)
        data = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
        if 200 <= resp.status_code < 300 and data.get("sid"):
            return {
                "status": "sent_to_provider",
                "provider": "twilio",
                "provider_message_id": data.get("sid"),
                "error_message": None,
            }
        err_msg = data.get("message") or f"Twilio returned HTTP {resp.status_code}"
        return {
            "status": "failed",
            "provider": "twilio",
            "provider_message_id": None,
            "error_message": err_msg[:300],
        }
    except Exception as e:
        return {
            "status": "failed",
            "provider": "twilio",
            "provider_message_id": None,
            "error_message": f"Twilio request error: {str(e)[:250]}",
        }


def _send_via_msg91(to_phone: str, body: str) -> dict:
    auth_key = os.getenv("MSG91_AUTH_KEY", "").strip()
    sender_id = os.getenv("MSG91_SENDER_ID", "").strip()
    template_id = os.getenv("MSG91_TEMPLATE_ID", "").strip()

    if not (auth_key and sender_id):
        return {
            "status": "failed",
            "provider": "msg91",
            "provider_message_id": None,
            "error_message": "MSG91 credentials (MSG91_AUTH_KEY, MSG91_SENDER_ID) are missing.",
        }

    mobile = normalize_phone_e164(to_phone).lstrip("+")
    headers = {
        "authkey": auth_key,
        "content-type": "application/json",
    }

    try:
        if template_id:
            url = "https://control.msg91.com/api/v5/flow/"
            payload = {
                "template_id": template_id,
                "sender": sender_id,
                "short_url": "0",
                "recipients": [{"mobiles": mobile, "message": body}],
            }
        else:
            url = "https://control.msg91.com/api/v2/sendsms"
            payload = {
                "sender": sender_id,
                "route": "4",
                "country": "91",
                "sms": [{"message": body, "to": [mobile[-10:]]}],
            }

        resp = requests.post(url, json=payload, headers=headers, timeout=15)
        data = resp.json() if "json" in resp.headers.get("content-type", "") else {}
        if 200 <= resp.status_code < 300 and str(data.get("type", "")).lower() == "success":
            return {
                "status": "sent_to_provider",
                "provider": "msg91",
                "provider_message_id": str(data.get("message") or data.get("request_id") or ""),
                "error_message": None,
            }
        err_msg = str(data.get("message") or f"MSG91 returned HTTP {resp.status_code}")
        return {
            "status": "failed",
            "provider": "msg91",
            "provider_message_id": None,
            "error_message": err_msg[:300],
        }
    except Exception as e:
        return {
            "status": "failed",
            "provider": "msg91",
            "provider_message_id": None,
            "error_message": f"MSG91 request error: {str(e)[:250]}",
        }


def send_sms(to_phone: str, body: str) -> dict:
    """
    Dispatch an SMS through the configured provider (MSG91 or Twilio).
    Never claims delivery when unconfigured or when the provider fails.
    """
    provider = os.getenv("SMS_PROVIDER", "none").strip().lower()
    if provider == "twilio":
        return _send_via_twilio(to_phone, body)
    if provider == "msg91":
        return _send_via_msg91(to_phone, body)
    return {
        "status": "failed",
        "provider": "none",
        "provider_message_id": None,
        "error_message": (
            "SMS provider is not configured on the server. "
            "Configure SMS_PROVIDER=twilio or msg91 in backend .env, or call family directly."
        ),
    }
