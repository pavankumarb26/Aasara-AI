import json
import os
from google import genai
from google.genai import types as genai_types
from services.ai_provider import _is_in_cooldown


def extract_document_fields(file_bytes: bytes, extension: str, filename: str) -> dict:
    """
    Extract key fields from an uploaded PDF or image document for citizen review.
    NEVER marks a document as Officially verified — caller must always set status
    to 'Uploaded - OCR not confirmed' until the citizen confirms the extracted details.
    """
    ext = (extension or "").lower().lstrip(".")
    mime_map = {
        "pdf": "application/pdf",
        "png": "image/png",
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
    }
    mime_type = mime_map.get(ext, "application/octet-stream")

    result = {
        "ocr_status": "not_extracted",
        "detected_document_type": "Unknown / Needs Confirmation",
        "extracted_fields": {},
        "summary": "File uploaded. Please verify and confirm the document details below.",
    }

    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    cooling, _ = _is_in_cooldown("gemini")
    if not gemini_key or cooling:
        result["summary"] = (
            "File uploaded. Automatic OCR extraction is currently unavailable; "
            "please review and confirm your document details manually."
        )
        return result

    try:
        client = genai.Client(api_key=gemini_key)
        prompt = (
            "Extract key visible fields from this Indian citizen document (such as document type, "
            "person name, certificate/ID number, issue date, issuing authority, or district) "
            "as a compact JSON object with keys: detected_document_type, name, id_number, "
            "issue_date, issuing_authority, notes. Return ONLY valid JSON. Do not invent missing fields."
        )
        response = client.models.generate_content(
            model=os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash",
            contents=[
                genai_types.Part.from_bytes(data=file_bytes, mime_type=mime_type),
                prompt,
            ],
            config=genai_types.GenerateContentConfig(temperature=0.1, max_output_tokens=350),
        )
        raw = (response.text or "").strip()
        if raw.startswith("```"):
            raw = raw.strip("`")
            if raw.startswith("json"):
                raw = raw[4:].strip()
        parsed = json.loads(raw)
        if isinstance(parsed, dict):
            result["ocr_status"] = "extracted_unconfirmed"
            result["detected_document_type"] = str(parsed.get("detected_document_type") or "Document")
            result["extracted_fields"] = {
                k: v for k, v in parsed.items() if k != "detected_document_type" and v
            }
            result["summary"] = "OCR extracted details below. Please confirm accuracy before using."
    except Exception:
        result["summary"] = (
            "File uploaded. Automatic OCR could not read text clearly; "
            "please enter or confirm the document details manually."
        )

    return result
