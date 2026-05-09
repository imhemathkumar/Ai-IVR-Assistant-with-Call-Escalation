import os
import json
import glob
import pickle
from pathlib import Path
from typing import List, Tuple

import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.utils.validation import check_is_fitted


# -----------------------------------------------------------
# FIX 1: Always store artifacts in a clean directory
# -----------------------------------------------------------
ROOT = Path(__file__).parent
ARTIFACTS_DIR = ROOT / "artifacts"
ARTIFACTS_DIR.mkdir(exist_ok=True)

VECTORIZER_PATH = ARTIFACTS_DIR / "vectorizer.pkl"
CORPUS_PATH = ARTIFACTS_DIR / "corpus.pkl"
QA_PATH = ARTIFACTS_DIR / "qa_pairs.pkl"


# -----------------------------------------------------------
# FIX 2: Use kagglehub safely
# -----------------------------------------------------------
def download_dataset() -> str:
    import kagglehub
    ds_id = "bitext/bitext-gen-ai-chatbot-customer-support-dataset"

    print(f"[train_kb] Downloading dataset: {ds_id}")
    path = kagglehub.dataset_download(ds_id)
    print("[train_kb] Dataset downloaded to:", path)
    return path


# -----------------------------------------------------------
# Parse CSV/JSON automatically
# -----------------------------------------------------------
def discover_qa_pairs(ds_path: str) -> List[Tuple[str, str]]:
    qa = []

    csv_files = glob.glob(os.path.join(ds_path, "**", "*.csv"), recursive=True)
    json_files = glob.glob(os.path.join(ds_path, "**", "*.json"), recursive=True)

    def extract(df: pd.DataFrame):
        candidates = [
            ("instruction", "response"),
            ("question", "answer"),
            ("prompt", "response"),
            ("input", "output"),
            ("query", "reply"),
            ("text", "label")
        ]

        for qcol, acol in candidates:
            if qcol in df.columns and acol in df.columns:
                for _, row in df[[qcol, acol]].dropna().iterrows():
                    q, a = str(row[qcol]).strip(), str(row[acol]).strip()
                    if q and a:
                        qa.append((q, a))
                return

        # fallback generic 2-column
        if df.shape[1] >= 2:
            c1, c2 = df.columns[:2]
            for _, row in df[[c1, c2]].dropna().iterrows():
                q, a = str(row[c1]).strip(), str(row[c2]).strip()
                if q and a:
                    qa.append((q, a))

    for f in csv_files:
        try:
            df = pd.read_csv(f)
            extract(df)
        except Exception as e:
            print(f"[train_kb] Failed reading CSV {f}: {e}")

    for f in json_files:
        try:
            with open(f, "r", encoding="utf-8") as fh:
                data = json.load(fh)
            if isinstance(data, list) and len(data) and isinstance(data[0], dict):
                extract(pd.DataFrame(data))
        except Exception as e:
            print(f"[train_kb] Failed reading JSON {f}: {e}")

    if not qa:
        raise RuntimeError("No Q/A pairs found!")

    print(f"[train_kb] Total QA pairs discovered: {len(qa)}")
    return qa


# -----------------------------------------------------------
# FIX 3: Build TF-IDF with guaranteed fitted vectorizer
# -----------------------------------------------------------
def build_and_save_index(qa_pairs: List[Tuple[str, str]]):

    # Build docs using ONLY questions (server uses questions)
    questions = [q for q, _ in qa_pairs]

    vectorizer = TfidfVectorizer(stop_words="english")
    X = vectorizer.fit_transform(questions)

    # Validate
    check_is_fitted(vectorizer)

    # Save
    pickle.dump(vectorizer, open(VECTORIZER_PATH, "wb"))
    pickle.dump(X, open(CORPUS_PATH, "wb"))
    pickle.dump(qa_pairs, open(QA_PATH, "wb"))

    print(f"[train_kb] Saved vectorizer, corpus, and QA pairs to: {ARTIFACTS_DIR}")


# -----------------------------------------------------------
# MAIN
# -----------------------------------------------------------
def main():
    ds = download_dataset()
    qa_pairs = discover_qa_pairs(ds)
    build_and_save_index(qa_pairs)
    print("[train_kb] Training complete!")


if __name__ == "__main__":
    main()
