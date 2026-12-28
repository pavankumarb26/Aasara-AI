
from services.conversation_service import (
    create_conversation,
    save_message,
    get_conversation_history
)

conversation_id = create_conversation()

save_message(
    conversation_id,
    "user",
    "My husband's name is Ramesh."
)

save_message(
    conversation_id,
    "assistant",
    "I understand. Your husband's name is Ramesh."
)

print("Conversation ID:", conversation_id)

print("\nSaved conversation:")

history = get_conversation_history(conversation_id)

for message in history:
    print(message["role"], ":", message["content"])
