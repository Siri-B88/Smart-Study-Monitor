
import torch
from transformers import AutoTokenizer, AutoModel

MODEL_NAME = "google-bert/bert-base-uncased"

def main():
    print("=" * 55)
    print("PRETRAINED BERT - FIRST EXPERIMENT")
    print("=" * 55)

    device = torch.device("cpu")

    print("\nLoading BERT tokenizer...")
    tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME)

    print("Loading pretrained BERT model...")
    model = AutoModel.from_pretrained(MODEL_NAME)

    model.to(device)
    model.eval()

    print("\nBERT loaded successfully!")

    test_texts = [
        "Python programming tutorial for beginners",
        "Funny gaming videos and comedy clips",
        "Pomodoro productivity timer for studying",
        "A random video with an unclear title"
    ]

    print("\nGenerating text embeddings...\n")

    for text in test_texts:
        inputs = tokenizer(
            text,
            return_tensors="pt",
            truncation=True,
            max_length=128
        )

        with torch.inference_mode():
            outputs = model(**inputs)

        embedding = outputs.last_hidden_state[:, 0, :]

        print("Input:", text)
        print("Embedding shape:", tuple(embedding.shape))
        print("Embedding generated successfully!")
        print("-" * 55)

    print("\nSUCCESS: PRETRAINED BERT IS WORKING!")

if __name__ == "__main__":
    main()
