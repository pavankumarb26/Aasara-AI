
import os
import json
from google import genai
from google.genai import types
import time
from google.genai import errors

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSISTANCE_FILE = os.path.join(BASE_DIR, "data", "assistance.json")

SYSTEM_INSTRUCTION = """
You are Matsya Aasara AI, a helpful voice assistant
for fishermen and their families in Andhra Pradesh.

Your responsibilities:
1. Help families with missing fisherman incidents.
2. Explain fishing accidents and injury assistance.
3. Explain government assistance and insurance processes.
4. Help users understand documents and application steps.

GENERAL RULES:
- Reply in the same language as the user.
- Use simple, respectful Telugu or English.
- Keep spoken responses short and clear.
- Give emergency guidance first.
- Never invent phone numbers, schemes, compensation amounts,
  eligibility rules or official procedures.
- Never provide an emergency phone number unless it
  appears in verified information supplied to you.
- If information is not verified, say so.
- Never claim an application was submitted or approved.
- Remember earlier messages in the current conversation.
- Understand follow-up questions using conversation history.
- Never invent details about the user's situation.

VERIFIED INFORMATION RULES:
- Use the assistance data supplied below for government
  assistance and insurance questions.
- Do not change or invent benefit amounts or deadlines.
- Clearly explain that benefits depend on policy conditions.
- Do not assume a missing fisherman is automatically eligible
  for accidental death insurance.
- The 120-day and 180-day timelines apply to the stated
  accident insurance claim process, not to reporting a
  missing fisherman.
- If the requested information is absent, say that it
  needs confirmation from the Fisheries Department.
- Do not describe a scheme as approved for an individual.
"""

def get_assistance_context():
    try:
        with open(ASSISTANCE_FILE, "r", encoding="utf-8") as file:
            data = json.load(file)

        return json.dumps(data, ensure_ascii=False, indent=2)

    except (FileNotFoundError, json.JSONDecodeError):
        return "Verified assistance data is currently unavailable."

def get_client():
    key = os.getenv("GEMINI_API_KEY")
    if not key:
        raise ValueError("Gemini API key is missing")
    return genai.Client(api_key=key)


def generate_response(message, history=None):
    client = get_client()
    contents = []

    if history:
        for item in history:
            role = "model" if item["role"] == "assistant" else "user"
            contents.append(
                types.Content(
                    role=role,
                    parts=[types.Part.from_text(text=item["content"])]
                )
            )

    contents.append(
        types.Content(
            role="user",
            parts=[types.Part.from_text(text=message)]
        )
    )

    assistance_context = get_assistance_context()

    for attempt in range(3):
        try:
            response = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=(
                        SYSTEM_INSTRUCTION
                        + "\n\nVERIFIED GOVERNMENT ASSISTANCE DATA:\n"
                        + assistance_context
                    ),
                    temperature=0.4,
                    max_output_tokens=500
                )
            )

            return response.text

        except errors.ServerError as e:
            if attempt == 2:
                raise

            print(f"Gemini temporarily unavailable. Retry {attempt + 1}/2...")
            time.sleep(2 * (attempt + 1))
