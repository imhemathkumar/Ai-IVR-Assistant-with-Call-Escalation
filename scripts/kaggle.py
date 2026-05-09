import os
import json
import glob
from pathlib import Path
import io
import requests

def _download_with_kagglehub() -> str:
    """
    Download a Kaggle dataset using kagglehub.
    Honours KAGGLE_DATASET_ID, else uses a sensible default.
    Returns the download root path.
    """
    try:
        import kagglehub  # type: ignore
    except Exception as e:
        print("[kaggle] kagglehub not installed:", e)
        # Fallback: assume CSVs already exist under scripts/
        return str(Path(__file__).parent)

    ds_id = os.environ.get("KAGGLE_DATASET_ID", "bitext/bitext-gen-ai-chatbot-customer-support-dataset")
    print(f"[kaggle] Downloading dataset: {ds_id}")
    root = kagglehub.dataset_download(ds_id)
    print("[kaggle] Downloaded to:", root)
    return root

def _download_from_url_to_json(url: str, out_json: str) -> None:
    """
    Download a CSV/TXT/JSON from a URL and normalize into {question, answer} JSON.
    Heuristics:
      - Try CSV auto-detection (sep=None, engine='python')
      - If JSON (list/dict), normalize known keys
      - Fallback to basic 'Q:' / 'A:' line parsing
    """
    import pandas as pd

    print(f"[kaggle] Fetching dataset from URL: {url}")
    resp = requests.get(url, timeout=60)
    resp.raise_for_status()
    text = resp.text.strip()

    # Try JSON first
    if text[:1] in ("[", "{"):
        try:
            data = json.loads(text)
            records = []
            if isinstance(data, list) and data and isinstance(data[0], dict):
                df = pd.DataFrame(data)
                records = _normalize_df_to_records(df)
            elif isinstance(data, dict):
                for key in ("data", "items", "rows"):
                    if key in data and isinstance(data[key], list) and data[key] and isinstance(data[key][0], dict):
                        df = pd.DataFrame(data[key])
                        records = _normalize_df_to_records(df)
                        break
            if records:
                os.makedirs(os.path.dirname(out_json), exist_ok=True)
                with open(out_json, "w", encoding="utf-8") as f:
                    json.dump(records, f, ensure_ascii=False, indent=2)
                print(f"[kaggle] Wrote {len(records)} QA pairs to {out_json} (JSON input)")
                return
        except Exception as e:
            print("[kaggle] JSON parse failed, will try CSV:", e)

    # Try CSV autodetect
    try:
        import pandas as pd
        df = pd.read_csv(io.StringIO(text), sep=None, engine="python")
        records = _normalize_df_to_records(df)
        if records:
            os.makedirs(os.path.dirname(out_json), exist_ok=True)
            with open(out_json, "w", encoding="utf-8") as f:
                json.dump(records, f, ensure_ascii=False, indent=2)
            print(f"[kaggle] Wrote {len(records)} QA pairs to {out_json} (CSV autodetect)")
            return
    except Exception as e:
        print("[kaggle] CSV autodetect failed:", e)

    # Fallback: simple Q/A line parsing
    records = []
    q, a = "", ""
    for line in text.splitlines():
        s = line.strip()
        if s.lower().startswith("q:"):
            if q and a:
                records.append({"question": q, "answer": a})
                q, a = "", ""
            q = s[2:].strip()
        elif s.lower().startswith("a:"):
            a = s[2:].strip()
        else:
            # append to the last seen piece
            if a:
                a += " " + s
            elif q:
                q += " " + s
    if q and a:
        records.append({"question": q, "answer": a})

    if not records:
        raise RuntimeError("Could not parse dataset from URL; please ensure it contains Q/A data.")
    os.makedirs(os.path.dirname(out_json), exist_ok=True)
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(records, f, ensure_ascii=False, indent=2)
    print(f"[kaggle] Wrote {len(records)} QA pairs to {out_json} (fallback Q:/A: parsing)")

def _normalize_csvs_to_json(download_root: str, out_json: str) -> None:
    """
    Look for all CSV files under the download root (and scripts/ as a fallback),
    normalize into {question, answer} pairs, and write a single JSON file.
    """
    import pandas as pd  # local import to keep CLI fast if unused

    # Collect CSVs (download root, then fallback to scripts/)
    csv_paths = []
    for pattern in ("**/*.csv", "*.csv"):
        csv_paths.extend(glob.glob(os.path.join(download_root, pattern), recursive=True))
    if not csv_paths:
        alt_root = Path(__file__).parent
        csv_paths.extend([str(p) for p in alt_root.glob("**/*.csv")])

    if not csv_paths:
        raise FileNotFoundError("No CSV files found to build dataset.json")

    records = []
    for p in csv_paths:
        try:
            df = pd.read_csv(p)
            records.extend(_normalize_df_to_records(df))
        except Exception as e:
            print(f"[kaggle] Skipping CSV due to error: {p} -> {e}")

    if not records:
        raise RuntimeError("No question/answer rows extracted from CSVs")

    os.makedirs(os.path.dirname(out_json), exist_ok=True)
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(records, f, ensure_ascii=False, indent=2)
    print(f"[kaggle] Wrote {len(records)} QA pairs to {out_json}")

def _normalize_df_to_records(df) -> list[dict]:
    cols_lower = {c.lower(): c for c in df.columns}
    q_col = next((cols_lower[c] for c in ("question", "prompt", "query", "user_input", "text", "utterance") if c in cols_lower), None)
    a_col = next((cols_lower[c] for c in ("answer", "response", "reply", "label") if c in cols_lower), None)
    if q_col is None:
        q_col = df.columns[0]
    if a_col is None:
        a_col = df.columns[1] if len(df.columns) > 1 else df.columns[0]
    records = []
    for _, row in df[[q_col, a_col]].dropna().iterrows():
        q = str(row[q_col]).strip()
        a = str(row[a_col]).strip()
        if q and a:
            records.append({"question": q, "answer": a})
    return records

def _export_kaggle_csvs_to_single_csv(
    download_root: str,
    out_csv: str,
    required_cols: tuple[str, ...] = ("instruction", "response"),
    preferred_order: tuple[str, ...] = ("flags", "instruction", "category", "intent", "response"),
) -> None:
    """
    Scan the Kaggle download root for CSVs that contain the required columns
    (default: instruction, response). Merge matching CSVs and write a single
    canonical CSV at out_csv, preserving the CSV format (no JSON).
    """
    import os
    import glob
    import pandas as pd

    csv_paths: list[str] = []
    for pattern in ("**/*.csv", "*.csv"):
        csv_paths.extend(glob.glob(os.path.join(download_root, pattern), recursive=True))

    if not csv_paths:
        raise FileNotFoundError(f"[kaggle] No CSV files found under: {download_root}")

    # Optional: allow pinning to a specific CSV filename via env
    preferred_file = os.environ.get("KAGGLE_DATASET_FILE")
    if preferred_file:
        csv_paths = [p for p in csv_paths if os.path.basename(p).lower() == preferred_file.lower()]
        if not csv_paths:
            raise FileNotFoundError(
                f"[kaggle] KAGGLE_DATASET_FILE='{preferred_file}' not found under: {download_root}"
            )

    # Collect CSVs that contain required columns (case-insensitive check)
    selected = []
    req_lower = {c.lower() for c in required_cols}
    for p in csv_paths:
        try:
            df = pd.read_csv(p)
            cols_lower = {c.lower(): c for c in df.columns}
            if req_lower.issubset(set(cols_lower.keys())):
                print(f"[kaggle] Using CSV: {p} (rows={len(df)})")
                selected.append(df)
            else:
                print(f"[kaggle] Skipping CSV (missing required columns {required_cols}): {p}")
        except Exception as e:
            print(f"[kaggle] Skipping CSV due to error: {p} -> {e}")

    if not selected:
        raise RuntimeError(
            f"[kaggle] No Kaggle CSV contained required columns: {required_cols}. "
            "Please verify the dataset format matches your example (e.g., flags,instruction,category,intent,response)."
        )

    import pandas as pd
    import os

    # Merge and normalize column order (keep data as-is; no semantic normalization)
    df_all = pd.concat(selected, ignore_index=True)
    df_all = df_all.dropna(how="all")

    # Reorder columns: put preferred_order first (when present), then the remaining in original order
    cols = list(df_all.columns)
    preferred = [c for c in preferred_order if c in cols]
    remainder = [c for c in cols if c not in preferred]
    df_all = df_all[preferred + remainder]

    os.makedirs(os.path.dirname(out_csv), exist_ok=True)
    df_all.to_csv(out_csv, index=False, encoding="utf-8")
    print(f"[kaggle] Wrote {len(df_all)} rows to {out_csv}")

def main():
    here = Path(__file__).parent
    out_csv = here / "data" / "dataset.csv"

    # Always use Kaggle for dataset source per requirements
    root = _download_with_kagglehub()
    _export_kaggle_csvs_to_single_csv(str(root), str(out_csv))

    print(f"[kaggle] Dataset ready as CSV at: {out_csv} (no JSON was created)")

if __name__ == "__main__":
    main()
