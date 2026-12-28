
from dotenv import load_dotenv
from services.gemini_service import generate_response
from services.conversation_service import (
    create_conversation,
    save_message,
    get_conversation_history,
    conversation_exists
)

load_dotenv()

choice = input("1. New conversation\n2. Continue conversation\nChoose: ")

if choice == "1":
    conversation_id = create_conversation()

elif choice == "2":
    conversation_id = int(input("Enter conversation ID: "))

    if not conversation_exists(conversation_id):
        print("Conversation not found.")
        exit()

else:
    print("Invalid choice.")
    exit()

print("\nConversation ID:", conversation_id)
print("Type 'exit' to stop\n")

while True:
    question = input("You: ")

    if question.lower() == "exit":
        print("Conversation saved.")
        break

    history = get_conversation_history(conversation_id)
    answer = generate_response(question, history)

    print("\nMatsya Aasara:", answer, "\n")

    save_message(conversation_id, "user", question)
    save_message(conversation_id, "assistant", answer)
