import os
import re
import uuid
import pickle
import json
import glob
import io
import hashlib
from gtts import gTTS
from typing import Dict, Any
from threading import Lock
from functools import lru_cache
import time
from datetime import datetime

from flask import Flask, request, jsonify, Response
from flask_cors import CORS

from openai import OpenAI

from context_flows import (
    ContextManager,
    FlowOrchestrator,
    FlowType,
    FlowState,
)

ARTIFACTS_DIR = os.environ.get("KB_ARTIFACT_DIR", os.path.join(os.path.dirname(__file__), "artifacts"))
VECTORIZER_PATH = os.path.join(ARTIFACTS_DIR, "vectorizer.pkl")
CORPUS_PATH = os.path.join(ARTIFACTS_DIR, "corpus.pkl")
QA_PATH = os.path.join(ARTIFACTS_DIR, "qa_pairs.pkl")
DATA_JSON_PATH = os.environ.get(
    "KB_DATA_JSON",
    os.path.join(os.path.dirname(__file__), "data", "dataset.json"),
)

TRANSLATE_API_URL = "https://libretranslate.com"
TRANSLATE_API_KEY = None

USE_LIBRETRANSLATE_PROVIDER = os.environ.get("USE_LIBRETRANSLATE_PROVIDER", "0") == "1"

OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY")
openai_client = OpenAI(api_key=OPENAI_API_KEY) if OPENAI_API_KEY else None

app = Flask(__name__)
CORS(app, supports_credentials=True)  # Allow browser-based frontend to call this server

# Lazy globals
_vectorizer = None
_corpus = None
_qa_pairs = None
_tts_model_name = "gTTS"
_tts_lock: "Lock" = Lock()

_tts_cache: Dict[str, tuple[bytes, float]] = {}
_tts_cache_lock = Lock()
_TTS_CACHE_TTL = 3600  # 1 hour TTL for cached audio
_MAX_CACHE_SIZE = 1000

_context_manager = ContextManager()

_conversation_history: Dict[str, list] = {}

def load_artifacts():
    global _vectorizer, _corpus, _qa_pairs
    if _vectorizer is not None:
        return
    if not _artifacts_present():
        print("[server] Artifacts missing; building from Kaggle CSV via train_kb...")
        try:
            import train_kb
            train_kb.main()
        except Exception as e:
            print("[server] Failed to train from Kaggle dataset:", e)
            raise

    with open(VECTORIZER_PATH, "rb") as f:
        _vectorizer = pickle.load(f)
    with open(CORPUS_PATH, "rb") as f:
        _corpus = pickle.load(f)
    with open(QA_PATH, "rb") as f:
        _qa_pairs = pickle.load(f)
    print("[server] Artifacts loaded.")

def retrieve_best_answer(query: str) -> str:
    # Returns the best-matching answer using cosine similarity; fallback if too low.
    from sklearn.metrics.pairwise import cosine_similarity
    import numpy as np

    if not query or not query.strip():
        return "Could you please repeat that?"
    q_vec = _vectorizer.transform([query])
    sims = cosine_similarity(q_vec, _corpus)[0]
    best_idx = int(sims.argmax())
    best_score = float(sims[best_idx])

    # Heuristic threshold
    if best_score < 0.15:
        return "I'm not entirely sure about that. We're connecting you to a live AI agent."
    return _substitute_placeholders(_qa_pairs[best_idx][1], query)

def _get_answer_confidence(query: str) -> float:
    """Get confidence score for the best matching answer"""
    from sklearn.metrics.pairwise import cosine_similarity
    import numpy as np

    if not query or not query.strip():
        return 0.0
    
    q_vec = _vectorizer.transform([query])
    sims = cosine_similarity(q_vec, _corpus)[0]
    best_score = float(sims.argmax())
    
    return best_score

def is_greeting(text: str) -> bool:
    t = text.strip().lower()
    return t in {"hi", "hello", "hey"} or re.search(r"\b(hi|hello|hey)\b", t) is not None

def is_thanks(text: str) -> bool:
    t = text.strip().lower()
    return t in {"thanks", "thank you", "thx"} or re.search(r"\b(thanks|thank you|thx)\b", t) is not None

def is_morning(text: str) -> bool:
    t = (text or "").strip().lower()
    return re.search(r"\bgood\s+(morning|afternoon|evening)\b", t) is not None

def is_bye(text: str) -> bool:
    t = (text or "").strip().lower()
    return t in {"bye", "goodbye"} or re.search(r"\b(bye|goodbye|see you|see ya)\b", t) is not None

def _load_from_json_and_build_artifacts() -> bool:
    """
    Load scripts/data/dataset.json -> build TF-IDF artifacts in-memory and persist to artifacts dir.
    Expects a list of {question, answer} items in the JSON.
    """
    try:
        if not os.path.exists(DATA_JSON_PATH):
            print(f"[server] dataset JSON not found at {DATA_JSON_PATH}")
            return False

        with open(DATA_JSON_PATH, "r", encoding="utf-8") as f:
            items = json.load(f)

        qa_pairs = []
        for it in items:
            q = (it.get("question") or it.get("prompt") or "").strip()
            a = (it.get("answer") or it.get("response") or "").strip()
            if q and a:
                qa_pairs.append((q, a))

        if not qa_pairs:
            print("[server] dataset JSON had no valid {question,answer} rows.")
            return False

        from sklearn.feature_extraction.text import TfidfVectorizer
        docs = [f"{q}\n{a}" for q, a in qa_pairs]
        vectorizer = TfidfVectorizer(stop_words="english")
        corpus = vectorizer.fit_transform(docs)

        os.makedirs(ARTIFACTS_DIR, exist_ok=True)
        with open(VECTORIZER_PATH, "wb") as f:
            pickle.dump(vectorizer, f)
        with open(CORPUS_PATH, "wb") as f:
            pickle.dump(corpus, f)
        with open(QA_PATH, "wb") as f:
            pickle.dump(qa_pairs, f)

        print(f"[server] Built artifacts from JSON and saved to {ARTIFACTS_DIR}")
        return True
    except Exception as e:
        print("[server] Failed building artifacts from JSON:", e)
        return False

# Helper to check if trained artifacts are present
def _artifacts_present() -> bool:
    return os.path.exists(VECTORIZER_PATH) and os.path.exists(CORPUS_PATH) and os.path.exists(QA_PATH)

def _substitute_placeholders(answer: str, user_message: str) -> str:
    if not answer:
        return answer
    msg = user_message or ""

    # Attempt to extract an order number: look for "order number 12345" or "order #12345" or any 6+ alnum run
    order_match = re.search(r"(?:order|purchase)\s*(?:number|#)?\s*([A-Za-z0-9-]{3,})", msg, re.IGNORECASE)
    if not order_match:
        order_match = re.search(r"\b([A-Za-z0-9-]{6,})\b", msg)  # generic fallback

    if order_match:
        order_no = order_match.group(1)
        answer = re.sub(r"\{\{\s*Order\s*Number\s*\}\}", order_no, answer, flags=re.IGNORECASE)

    return answer

def _locale_to_lang(locale: str) -> str:
    l = (locale or "").lower()
    if l.startswith("hi"):
        return "hi"
    if l.startswith("te"):
        return "te"
    if l.startswith("ta"):
        return "ta"
    # default (and everything else) to English
    return "en"

def _detect_lang_from_text(text: str) -> str:
    if not text:
        return "en"
    for ch in text:
        oc = ord(ch)
        # Telugu: U+0C00–U+0C7F
        if 0x0C00 <= oc <= 0x0C7F:
            return "te"
        # Tamil: U+0B80–U+0BFF
        if 0x0B80 <= oc <= 0x0BFF:
            return "ta"
        # Devanagari (Hindi): U+0900–U+097F
        if 0x0900 <= oc <= 0x097F:
            return "hi"
    # Try googletrans detection if script heuristic didn't fire
    try:
        from googletrans import Translator  # type: ignore
        det = Translator().detect(text)
        code = (getattr(det, "lang", "") or "").lower()
        if code.startswith("hi"):
            return "hi"
        if code.startswith("te"):
            return "te"
        if code.startswith("ta"):
            return "ta"
    except Exception as e:
        print("[server] googletrans.detect error:", e)
    return "en"

def _normalize_lang(code: str) -> str:
    c = (code or "en").lower()
    # map locales to ISO-639-1 codes used by providers
    if c.startswith("hi"):
        return "hi"
    if c.startswith("te"):
        return "te"
    if c.startswith("ta"):
        return "ta"
    return "en"

def _try_deep_translator_google(text: str, source: str, target: str) -> str | None:
    try:
        from deep_translator import GoogleTranslator
        src = "auto" if not source else _normalize_lang(source)
        tgt = _normalize_lang(target)
        out = GoogleTranslator(source=src, target=tgt).translate(text)
        return out if isinstance(out, str) and out.strip() else None
    except Exception as e:
        print("[server] deep-translator GoogleTranslator error:", e)
        return None

def _try_googletrans(text: str, source: str, target: str) -> str | None:
    try:
        from googletrans import Translator
        src = _normalize_lang(source)
        tgt = _normalize_lang(target)
        tr = Translator()
        res = tr.translate(text, src=(src or "auto"), dest=tgt)
        return getattr(res, "text", None)
    except Exception as e:
        print("[server] googletrans error:", e)
        return None

def _try_mtranslate(text: str, source: str, target: str) -> str | None:
    try:
        import mtranslate
        tgt = _normalize_lang(target)
        src = _normalize_lang(source)
        # mtranslate API: translate(text, to_language, from_language='auto')
        out = mtranslate.translate(text, tgt, src if src else "auto")
        return out if isinstance(out, str) and out.strip() else None
    except Exception as e:
        print("[server] mtranslate error:", e)
        return None

def _try_deep_translator_libre(text: str, source: str, target: str) -> str | None:
    try:
        from deep_translator import LibreTranslateTranslator  # type: ignore
        src = _normalize_lang(source) or "auto"
        tgt = _normalize_lang(target)
        out = LibreTranslateTranslator(source=src, target=tgt).translate(text)
        return out if isinstance(out, str) and out.strip() else None
    except Exception as e:
        print("[server] deep-translator LibreTranslate error:", e)
        return None

def _try_libretranslatepy(text: str, source: str, target: str) -> str | None:
    try:
        from libretranslatepy import LibreTranslateAPI  # type: ignore
        # Note: libretranslatepy needs a server URL; defaults are typically public instances.
        # Using https://libretranslate.com implicitly; no API key is required.
        lt = LibreTranslateAPI("https://libretranslate.com")
        src = _normalize_lang(source) or "auto"
        tgt = _normalize_lang(target)
        out = lt.translate(text, source=src, target=tgt)
        return out if isinstance(out, str) and out.strip() else None
    except Exception as e:
        print("[server] libretranslatepy error:", e)
        return None

def _try_argostranslate(text: str, source: str, target: str) -> str | None:
    # offline fallback for resiliency
    try:
        s = _normalize_lang(source)
        t = _normalize_lang(target)
        if s == t:
            return text
        from argostranslate import translate as argos_translate, package as argos_package
        # ensure we have a translator; attempt install if missing
        installed = argos_translate.get_installed_languages()
        from_lang = next((l for l in installed if l.code == s), None)
        to_lang = next((l for l in installed if l.code == t), None)
        if not (from_lang and to_lang):
            try:
                argos_package.update_package_index()
                available = argos_package.get_available_packages()
                pkg = next((p for p in available if p.from_code == s and p.to_code == t), None)
                if not pkg:
                    pkg = next((p for p in available if p.from_code == t and p.to_code == s), None)
                if pkg:
                    pkg_path = argos_package.download_package(pkg)
                    argos_package.install_from_path(pkg_path)
                installed = argos_translate.get_installed_languages()
                from_lang = next((l for l in installed if l.code == s), None)
                to_lang = next((l for l in installed if l.code == t), None)
            except Exception as ie:
                print("[server] argos install error:", ie)
        if from_lang and to_lang:
            translator = from_lang.get_translation(to_lang)
            if translator:
                return translator.translate(text)
        return None
    except Exception as e:
        print("[server] argostranslate error:", e)
        return None

def _translate_multi_provider(text: str, source: str, target: str) -> str:
    if not text or _normalize_lang(source) == _normalize_lang(target):
        return text
    providers = [
        _try_deep_translator_google,  # deep-translator (Google)
        _try_googletrans,             # googletrans
        _try_mtranslate,              # mtranslate
        _try_deep_translator_libre,   # deep-translator (LibreTranslate provider)
        _try_libretranslatepy,        # libretranslatepy
        _try_argostranslate,          # offline fallback
    ]
    for fn in providers:
        out = fn(text, source, target)
        if isinstance(out, str) and out.strip() and (out.strip() != text.strip() or _normalize_lang(source) != _normalize_lang(target)):
            return out
    return text

def _translate(text: str, source: str, target: str) -> str:
    try:
        return _translate_multi_provider(text, source, target)
    except Exception as e:
        print("[server] translate dispatcher error:", e)
        return text

def _lang_to_voice_locale(lang: str) -> str:
    l = (lang or "en").lower()
    if l == "hi":
        return "hi-IN"
    if l == "te":
        return "te-IN"
    if l == "ta":
        return "ta-IN"
    return "en-US"

def _extract_name(text: str):
    if not text:
        return None
    t = text.strip()

    # Pattern-based extractions
    patterns = [
        r"\bmy\s+name\s+is\s+([A-Za-zÀ-ÖØ-öø-ÿ' -]{2,})",
        r"\bi\s*am\s+([A-Za-zÀ-ÖØ-öø-ÿ' -]{2,})",
        r"\bI'm\s+([A-Za-zÀ-ÖØ-öø-ÿ' -]{2,})",
        r"\bThis\s+is\s+([A-Za-zÀ-ÖØ-öø-ÿ' -]{2,})",
        r"\bname\s*[:\-]\s*([A-Za-zÀ-ÖØ-öø-ÿ' -]{2,})",
        r"\bname\s+is\s+([A-Za-zÀ-ÖØ-öø-ÿ' -]{2,})",
    ]
    for pat in patterns:
        m = re.search(pat, t, flags=re.IGNORECASE)
        if m:
            return m.group(1).strip()

    # Standalone name heuristic: 1-3 words, alphabetic with optional ' and -, avoid common small-talk
    low = t.lower()
    if (
        len(t.split()) <= 3
        and not is_greeting(low)
        and not is_thanks(low)
        and not is_morning(low)
        and not is_bye(low)
        and re.fullmatch(r"[A-Za-zÀ-ÖØ-öø-ÿ' -]{2,}", t) is not None
    ):
        return t.strip()

    return None

def _normalize_lang_for_tts(lang: str) -> str:
    l = (lang or "en").lower()
    if l.startswith("hi"):
        return "hi"
    if l.startswith("te"):
        return "te"
    if l.startswith("ta"):
        return "ta"
    return "en"

def _get_cache_key(text: str, lang: str) -> str:
    """Generate cache key for TTS synthesis."""
    return hashlib.md5(f"{text}|{lang}".encode()).hexdigest()

def _clear_old_cache_entries():
    """Remove expired cache entries to prevent memory bloat."""
    current_time = time.time()
    expired = [k for k, (_, ts) in _tts_cache.items() if current_time - ts > _TTS_CACHE_TTL]
    for k in expired:
        del _tts_cache[k]

def synthesize_tts_mp3(text: str, lang: str) -> bytes | None:
    """Synthesize TTS with caching for fast responses. STRICT gTTS - must succeed."""
    try:
        if not text or not text.strip():
            print(f"[server] TTS ERROR: Empty text provided")
            return None
            
        code = _normalize_lang_for_tts(lang)
        cache_key = _get_cache_key(text, code)
        
        # Check cache first
        with _tts_cache_lock:
            if cache_key in _tts_cache:
                audio_data, timestamp = _tts_cache[cache_key]
                # Verify cache entry hasn't expired
                if time.time() - timestamp < _TTS_CACHE_TTL:
                    print(f"[server] TTS cache HIT ({len(audio_data)} bytes) for: {text[:30]}... lang={code}")
                    return audio_data
                else:
                    print(f"[server] TTS cache expired for: {text[:30]}...")
                    del _tts_cache[cache_key]
        
        # Synthesize fresh audio
        start_time = time.time()
        buf = io.BytesIO()
        
        try:
            print(f"[server] TTS synthesis starting for lang={code}, text length={len(text)}")
            gtts_obj = gTTS(text=text, lang=code, slow=False, timeout=10)  # Increased timeout to 10s
            gtts_obj.write_to_fp(buf)
            elapsed = time.time() - start_time
            buf.seek(0)
            audio_data = buf.read()
            
            if not audio_data or len(audio_data) == 0:
                print(f"[server] ERROR: gTTS returned empty buffer for lang={code}")
                return None
                
            print(f"[server] TTS synthesis SUCCESS: {len(audio_data)} bytes in {elapsed:.2f}s for language {code}")
            
            # Cache the result
            with _tts_cache_lock:
                # Clean up cache if too large
                if len(_tts_cache) >= _MAX_CACHE_SIZE:
                    _clear_old_cache_entries()
                    if len(_tts_cache) >= _MAX_CACHE_SIZE:
                        oldest_key = min(_tts_cache.keys(), key=lambda k: _tts_cache[k][1])
                        del _tts_cache[oldest_key]
                
                _tts_cache[cache_key] = (audio_data, time.time())
            
            return audio_data
            
        except Exception as gTTS_err:
            elapsed = time.time() - start_time
            print(f"[server] ERROR: gTTS synthesis failed after {elapsed:.2f}s for lang={code}: {gTTS_err}")
            import traceback
            traceback.print_exc()
            return None
            
    except Exception as e:
        print(f"[server] CRITICAL gTTS synth error: {e}")
        import traceback
        traceback.print_exc()
        return None

@app.route("/health", methods=["GET"])
def health():
    try:
        loaded = _vectorizer is not None and _corpus is not None and _qa_pairs is not None
        if not loaded and _artifacts_present():
            load_artifacts()
            loaded = True
        qa_count = len(_qa_pairs) if (_qa_pairs is not None) else 0
        dataset_ready = _artifacts_present() and loaded
        tts_ready = True  # gTTS is lightweight
        return jsonify({
            "status": "ok",
            "backend": True,
            "datasetReady": bool(dataset_ready),
            "dataset": bool(dataset_ready),
            "qaCount": qa_count,
            "artifactsDir": ARTIFACTS_DIR,
            "ttsReady": bool(tts_ready),
            "ttsModel": "gTTS",
        }), 200
    except Exception as e:
        return jsonify({"status": "error", "backend": False, "datasetReady": False, "dataset": False, "error": str(e)}), 500

@app.route("/languages", methods=["GET"])
def languages():
    # Exposed for frontend selector; Web Speech supports many - we provide common defaults
    return jsonify([
        {"code": "en-US", "label": "English (US)"},
        {"code": "hi-IN", "label": "हिन्दी (IN)"},
        {"code": "te-IN", "label": "తెలుగు (IN)"},
        {"code": "ta-IN", "label": "தமிழ் (IN)"},
        {"code": "es-ES", "label": "Español (ES)"},
        {"code": "fr-FR", "label": "Français (FR)"},
        {"code": "de-DE", "label": "Deutsch (DE)"},
    ])

@app.route("/chat", methods=["POST"])
def chat():
    load_artifacts()
    data: Dict[str, Any] = request.get_json(force=True) or {}
    message = str(data.get("message", "")).strip()
    user_name = str(data.get("name", "")).strip()
    locale = str(data.get("language", "en-US")).strip()
    dataset_only = bool(data.get("datasetOnly", False))  # Flag for chat-only mode
    
    # CRITICAL: Detect language from user's actual message (for multi-language support)
    detected_lang = _detect_lang_from_text(message)
    locale_lang = _locale_to_lang(locale)
    
    print(f"[server] =====CHAT REQUEST===== Message: {message[:50]}... | Detected: {detected_lang} | Locale: {locale_lang} | DatasetOnly: {dataset_only}")

    force = bool(data.get("forceReplyLanguage") or data.get("force_reply_language"))

    # Pick reply language: Always respect detected language if not English
    if detected_lang and detected_lang != "en":
        reply_lang = detected_lang  # User spoke in non-English, respond in same language
        print(f"[server] User spoke in {detected_lang}, responding in {detected_lang}")
    elif force:
        reply_lang = locale_lang
    else:
        reply_lang = locale_lang  # Default to user's selected locale language

    print(f"[server] Using reply language: {reply_lang}")
    reply_voice_locale = _lang_to_voice_locale(reply_lang)

    session_id = data.get("sessionId") or str(uuid.uuid4())

    # translate incoming message to English for retrieval
    english_msg = message if detected_lang == "en" else _translate(message, detected_lang, "en")

    # Check if we're in the name collection flow
    flow_state = _context_manager.get_flow_state(session_id)
    
    if flow_state == FlowState.ASKING_NAME and is_bye(english_msg):
        reply_en = "Goodbye!"
        reply = reply_en if reply_lang == "en" else _translate(reply_en, "en", reply_lang)
        _context_manager.set_flow_state(session_id, FlowState.NORMAL)
        return jsonify({"reply": reply, "sessionId": session_id, "replyLanguage": reply_voice_locale})

    if flow_state == FlowState.ASKING_NAME:
        name_from_msg = _extract_name(english_msg) if not user_name else None
        if not user_name and name_from_msg:
            user_name = name_from_msg
            _context_manager.set_flow_state(session_id, FlowState.NORMAL)
            reply_en = f"{user_name}, how can I help you?"
            reply = reply_en if reply_lang == "en" else _translate(reply_en, "en", reply_lang)
            return jsonify({"reply": reply, "sessionId": session_id, "name": user_name, "replyLanguage": reply_voice_locale})
        else:
            reply_en = "Could you tell me your name?"
            reply = reply_en if reply_lang == "en" else _translate(reply_en, "en", reply_lang)
            return jsonify({"reply": reply, "sessionId": session_id, "askedName": True, "replyLanguage": reply_voice_locale})

    if is_greeting(english_msg):
        _context_manager.set_flow_state(session_id, FlowState.ASKING_NAME)
        reply_en = "Hello! How can I help you today?\nMay I know your name?"
        reply = reply_en if reply_lang == "en" else _translate(reply_en, "en", reply_lang)
        return jsonify({"reply": reply, "sessionId": session_id, "askedName": True, "replyLanguage": reply_voice_locale, "responseSource": "dataset", "autoSpeak": True})

    if is_morning(english_msg):
        m = re.search(r"\bgood\s+(morning|afternoon|evening)\b", english_msg, re.IGNORECASE)
        period = (m.group(1).lower() if m else "morning")
        if user_name:
            reply_en = f"Good {period} {user_name}"
            reply = reply_en if reply_lang == "en" else _translate(reply_en, "en", reply_lang)
            return jsonify({"reply": reply, "sessionId": session_id, "name": user_name, "replyLanguage": reply_voice_locale, "responseSource": "dataset", "autoSpeak": True})
        else:
            reply_en = f"Good {period}! May I know your name?"
            reply = reply_en if reply_lang == "en" else _translate(reply_en, "en", reply_lang)
            _context_manager.set_flow_state(session_id, FlowState.ASKING_NAME)
            return jsonify({"reply": reply, "sessionId": session_id, "askedName": True, "replyLanguage": reply_voice_locale, "responseSource": "dataset", "autoSpeak": True})

    if is_bye(english_msg):
        reply_en = "Goodbye!"
        reply = reply_en if reply_lang == "en" else _translate(reply_en, "en", reply_lang)
        _context_manager.clear_context(session_id)
        if session_id in _conversation_history:
            del _conversation_history[session_id]
        return jsonify({"reply": reply, "sessionId": session_id, "replyLanguage": reply_voice_locale, "responseSource": "dataset", "autoSpeak": True})

    if is_thanks(english_msg):
        reply_en = "You're welcome. Is there anything else I can help you with?"
        reply = reply_en if reply_lang == "en" else _translate(reply_en, "en", reply_lang)
        return jsonify({"reply": reply, "sessionId": session_id, "name": user_name, "replyLanguage": reply_voice_locale, "responseSource": "dataset", "autoSpeak": True})

    # First try knowledge base for high confidence matches
    answer_en = retrieve_best_answer(english_msg)
    answer_confidence = _get_answer_confidence(english_msg)
    
    # If dataset_only mode is enabled (chat section), ONLY return dataset answers - NO fallback to OpenAI
    if dataset_only:
        print("[server] Dataset-only mode enabled (chat) - returning dataset answer or failure message, NO OpenAI fallback")
        if answer_confidence >= 0.25:  # Threshold for dataset-only mode
            if user_name:
                answer_en = f"{user_name}, {answer_en}"
            reply = answer_en if reply_lang == "en" else _translate(answer_en, "en", reply_lang)
            print("[server] Dataset-only response: confidence={:.2f}".format(answer_confidence))
            return jsonify({
                "reply": reply, 
                "sessionId": session_id, 
                "name": user_name, 
                "replyLanguage": reply_voice_locale,
                "responseSource": "dataset",
                "autoSpeak": True
            })
        else:
            # No dataset match found in dataset-only mode - return explicit message, do NOT fallback
            fallback_reply = "I don't have information about that in my knowledge base. Could you rephrase your question or contact support?"
            fallback_reply_translated = fallback_reply if reply_lang == "en" else _translate(fallback_reply, "en", reply_lang)
            print("[server] Dataset-only mode (chat) - no match found (confidence={:.2f}), NOT using OpenAI fallback".format(answer_confidence))
            return jsonify({
                "reply": fallback_reply_translated, 
                "sessionId": session_id, 
                "name": user_name, 
                "replyLanguage": reply_voice_locale,
                "responseSource": "dataset",
                "autoSpeak": False
            })
    
    # If we have a high-confidence dataset answer, use it immediately (with strict gTTS requirement)
    if answer_confidence >= 0.35:  # High confidence threshold
        flow_type = FlowOrchestrator.detect_flow_type(english_msg)
        existing_context = _context_manager.get_context(session_id)
        
        if user_name:
            answer_en = f"{user_name}, {answer_en}"
        reply = answer_en if reply_lang == "en" else _translate(answer_en, "en", reply_lang)
        
        # Track flow context if relevant for future interactions
        if flow_type and not existing_context:
            ctx = _context_manager.create_context(session_id, flow_type)
            if flow_type in [FlowType.ORDER_INQUIRY, FlowType.ORDER_CANCELLATION]:
                order_num = FlowOrchestrator.extract_order_number(english_msg)
                if order_num:
                    ctx.order_number = order_num
        
        print("[server] High-confidence dataset match ({:.2f}) - using gTTS".format(answer_confidence))
        return jsonify({
            "reply": reply, 
            "sessionId": session_id, 
            "name": user_name, 
            "replyLanguage": reply_voice_locale,
            "responseSource": "dataset",
            "autoSpeak": True
        })
    
    # If dataset confidence is low, try OpenAI for accurate responses
    if openai_client:
        print("[server] Low confidence ({:.2f}) - using OpenAI for better accuracy".format(answer_confidence))
        answer_en, should_escalate = get_openai_response(english_msg, session_id, reply_lang, user_name)
        
        # Translate response if needed
        if user_name and not answer_en.startswith(user_name):
            answer_en = f"{user_name}, {answer_en}"
        reply = answer_en if reply_lang == "en" else _translate(answer_en, "en", reply_lang)
        
        # If OpenAI suggests escalation, mark it
        if should_escalate:
            return jsonify({
                "reply": reply,
                "sessionId": session_id,
                "name": user_name,
                "replyLanguage": reply_voice_locale,
                "escalate": True,
                "escalationReason": "Command not in dataset - OpenAI recommendation to escalate",
                "responseSource": "openai",
                "autoSpeak": True
            })
        
        print("[server] OpenAI response generated successfully (not escalating)")
        return jsonify({
            "reply": reply, 
            "sessionId": session_id, 
            "name": user_name, 
            "replyLanguage": reply_voice_locale,
            "responseSource": "openai",
            "autoSpeak": True
        })
    
    # Fallback: Use flow detection if no OpenAI is available
    flow_type = FlowOrchestrator.detect_flow_type(english_msg)
    existing_context = _context_manager.get_context(session_id)
    
    # If we detect a flow type, use guided flow (still from dataset)
    if flow_type:
        ctx = existing_context or _context_manager.create_context(session_id, flow_type)
        
        # Extract relevant information from the message
        if flow_type in [FlowType.ORDER_INQUIRY, FlowType.ORDER_CANCELLATION]:
            order_num = FlowOrchestrator.extract_order_number(english_msg)
            if order_num:
                ctx.order_number = order_num
        
        # Generate guided next prompt
        next_prompt = FlowOrchestrator.get_next_prompt(flow_type, ctx)
        reply_en = next_prompt
        reply = reply_en if reply_lang == "en" else _translate(reply_en, "en", reply_lang)
        
        print("[server] Using flow-based response for type:", flow_type.value)
        return jsonify({
            "reply": reply,
            "sessionId": session_id,
            "name": user_name,
            "replyLanguage": reply_voice_locale,
            "flowType": flow_type.value,
            "context": ctx.to_dict(),
            "responseSource": "dataset",
            "autoSpeak": True
        })
    
    # Final fallback: Return dataset answer even if low confidence (with gTTS)
    print("[server] No high-confidence match, no OpenAI, no flow detected - using dataset fallback with gTTS")
    if user_name:
        answer_en = f"{user_name}, {answer_en}"
    reply = answer_en if reply_lang == "en" else _translate(answer_en, "en", reply_lang)
    return jsonify({
        "reply": reply, 
        "sessionId": session_id, 
        "name": user_name, 
        "replyLanguage": reply_voice_locale,
        "responseSource": "dataset",
        "autoSpeak": True
    })

# Add a hot-reload endpoint to re-read artifacts after retraining
@app.route("/reload", methods=["POST"])
def reload():
    global _vectorizer, _corpus, _qa_pairs
    _vectorizer = None
    _corpus = None
    _qa_pairs = None
    if not _artifacts_present():
        return jsonify({"ok": False, "message": "Artifacts not found", "artifactsDir": ARTIFACTS_DIR}), 400
    load_artifacts()
    return jsonify({"ok": True, "qaCount": len(_qa_pairs)}), 200

@app.route("/tts", methods=["POST"])
def tts_route():
    """Fast TTS endpoint with language-specific synthesis - STRICT gTTS, no fallback."""
    try:
        data = request.get_json(force=True) or {}
        text = str(data.get("text", "")).strip()
        lang = str(data.get("language", "en")).strip()
        
        if not text:
            print("[server] TTS ERROR: Missing text in request")
            return jsonify({"error": "Missing text"}), 400
        
        print(f"[server] TTS request: text={text[:30]}... lang={lang}")
        
        normalized_lang = _normalize_lang_for_tts(lang)
        print(f"[server] TTS normalized language: {normalized_lang}")
        
        mp3 = synthesize_tts_mp3(text, normalized_lang)
        if mp3 and len(mp3) > 0:
            print(f"[server] TTS synthesis successful: {len(mp3)} bytes returned for {normalized_lang}")
            return Response(mp3, mimetype="audio/mpeg", headers={
                "Cache-Control": "public, max-age=3600",
                "Content-Type": "audio/mpeg",
                "Content-Length": str(len(mp3))
            })
        
        print(f"[server] TTS synthesis failed for {normalized_lang}, attempting fallback to English")
        
        # Fallback to English only if requested language failed
        mp3_en = synthesize_tts_mp3(text, "en")
        if mp3_en and len(mp3_en) > 0:
            print(f"[server] TTS English fallback successful: {len(mp3_en)} bytes returned")
            return Response(mp3_en, mimetype="audio/mpeg", headers={
                "Cache-Control": "public, max-age=3600",
                "Content-Type": "audio/mpeg",
                "Content-Length": str(len(mp3_en))
            })
        
        print("[server] CRITICAL: TTS unavailable - both language and English fallback failed")
        return jsonify({"error": "TTS unavailable"}), 503
    except Exception as e:
        print(f"[server] CRITICAL TTS route error: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({"error": "TTS error", "details": str(e)}), 500

@app.route("/tts/warmup", methods=["GET", "POST"])
def tts_warmup():
    try:
        return jsonify({"ok": True, "ttsReady": True, "ttsModel": "gTTS"}), 200
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500

@app.route("/context", methods=["GET", "POST"])
def manage_context():
    """Get or update conversation context"""
    session_id = request.args.get("sessionId")
    
    if request.method == "GET":
        if not session_id:
            return jsonify({"error": "sessionId required"}), 400
        
        ctx = _context_manager.get_context(session_id)
        if not ctx:
            return jsonify({"context": None}), 200
        return jsonify({"context": ctx.to_dict()}), 200
    
    # POST: handle JSON body
    data = request.get_json(force=True) or {}
    session_id = session_id or data.get("sessionId")
    
    if not session_id:
        return jsonify({"error": "sessionId required"}), 400
    
    action = data.get("action")
    
    if action == "create":
        flow_type_str = data.get("flowType", "general_support")
        flow_type = FlowType[flow_type_str.upper()] if hasattr(FlowType, flow_type_str.upper()) else FlowType.GENERAL_SUPPORT
        ctx = _context_manager.create_context(session_id, flow_type)
        return jsonify({"context": ctx.to_dict()}), 200
    
    elif action == "update":
        ctx = _context_manager.update_context(session_id, **{k: v for k, v in data.items() if k not in ["action", "sessionId"]})
        if not ctx:
            return jsonify({"error": "Context not found"}), 404
        return jsonify({"context": ctx.to_dict()}), 200
    
    elif action == "clear":
        _context_manager.clear_context(session_id)
        return jsonify({"ok": True}), 200
    
    return jsonify({"error": "Invalid action"}), 400

@app.route("/flow-next-prompt", methods=["POST"])
def get_flow_prompt():
    """Get next prompt based on flow state"""
    data = request.get_json(force=True) or {}
    session_id = data.get("sessionId")
    
    if not session_id:
        return jsonify({"error": "sessionId required"}), 400
    
    ctx = _context_manager.get_context(session_id)
    if not ctx:
        return jsonify({"prompt": "How can I help you?"}), 200
    
    prompt = FlowOrchestrator.get_next_prompt(ctx.flow_type, ctx)
    return jsonify({"prompt": prompt, "flowType": ctx.flow_type.value, "state": ctx.state.value}), 200

def get_openai_response(message: str, session_id: str, language: str = "en", user_name: str = "") -> tuple[str, bool]:
    """
    Get response from OpenAI GPT-4o-mini for fast, accurate responses.
    Falls back to knowledge base if OpenAI is unavailable.
    Returns: (response_text, should_escalate)
    """
    if not openai_client:
        print("[server] OpenAI client not initialized - missing API key")
        return retrieve_best_answer(message), False
    
    try:
        # Determine language name for the prompt
        lang_name_map = {
            "en": "English",
            "hi": "Hindi",
            "te": "Telugu",
            "ta": "Tamil",
        }
        lang_name = lang_name_map.get(language, "English")
        
        # Initialize or get conversation history
        if session_id not in _conversation_history:
            _conversation_history[session_id] = []
        
        history = _conversation_history[session_id]
        
        # Build concise system message for faster responses
        system_message = {
            "role": "system",
            "content": f"""You are a friendly and efficient customer service assistant.
Respond concisely in {lang_name}. Keep responses under 100 words.
Be helpful but clear when transferring customers to live agents.
Customer name: {user_name if user_name else 'Guest'}."""
        }
        
        # Add user message to history
        history.append({"role": "user", "content": message})
        
        # Keep only last 8 messages to avoid token limits and reduce API calls
        if len(history) > 8:
            history = history[-8:]
            _conversation_history[session_id] = history
        
        # Make OpenAI API call with optimized parameters for speed
        response = openai_client.chat.completions.create(
            model="gpt-4o-mini",  # Fastest and cheapest GPT-4 variant
            messages=[system_message] + history,
            max_tokens=120,  # Reduced for faster response
            temperature=0.6,  # Slightly lower for consistency
            top_p=0.9,  # Slightly lower for consistency
        )
        
        assistant_message = response.choices[0].message.content.strip()
        
        # Add assistant response to history
        history.append({"role": "assistant", "content": assistant_message})
        
        # Check if we should escalate based on response content
        escalation_indicators = [
            "transfer", "live agent", "escalate", "speak to someone",
            "connect you", "human representative", "human agent",
            "transfer you", "i'll transfer", "we'll transfer"
        ]
        should_escalate = any(indicator in assistant_message.lower() for indicator in escalation_indicators)
        
        print(f"[server] OpenAI response successful (escalate: {should_escalate})")
        return assistant_message, should_escalate
        
    except Exception as e:
        print(f"[server] OpenAI API error: {e}")
        # Fallback to knowledge base
        print("[server] Falling back to knowledge base")
        return retrieve_best_answer(message), False

@app.route("/escalation/agent", methods=["POST"])
def escalation_agent():
    """Agent response endpoint for call escalation - Dataset first, OpenAI fallback."""
    load_artifacts()
    try:
        data = request.get_json(force=True) or {}
        message = str(data.get("message", "")).strip()
        language = str(data.get("language", "en")).strip()
        session_id = str(data.get("sessionId", str(uuid.uuid4()))).strip()
        user_name = str(data.get("userName", "")).strip()
        
        if not message:
            return jsonify({"error": "Missing message"}), 400
        
        print(f"[escalation] Agent request: message={message[:50]}... lang={language}")
        
        # Step 1: Try dataset first (HIGH confidence threshold for escalation)
        answer_en = retrieve_best_answer(message)
        answer_confidence = _get_answer_confidence(message)
        
        print(f"[escalation] Dataset confidence: {answer_confidence:.2f}")
        
        # If dataset has high confidence match, use it immediately
        if answer_confidence >= 0.4:  # Higher threshold for escalation
            print(f"[escalation] Using dataset response (confidence={answer_confidence:.2f})")
            
            if user_name and not answer_en.startswith(user_name):
                answer_en = f"{user_name}, {answer_en}"
            
            # Translate if needed
            reply = answer_en if language.lower() == "en" else _translate(answer_en, "en", language)
            
            return jsonify({
                "text": reply,
                "resolved": False,
                "nextAction": "continue",
                "confidence": answer_confidence,
                "responseSource": "dataset",
                "autoSpeak": True
            })
        
        # Step 2: Dataset confidence is low, use OpenAI
        if not openai_client:
            print("[escalation] OpenAI not available, using dataset fallback")
            if user_name and not answer_en.startswith(user_name):
                answer_en = f"{user_name}, {answer_en}"
            reply = answer_en if language.lower() == "en" else _translate(answer_en, "en", language)
            return jsonify({
                "text": reply,
                "resolved": False,
                "nextAction": "continue",
                "confidence": answer_confidence,
                "responseSource": "dataset",
                "autoSpeak": True
            })
        
        print(f"[escalation] Low confidence ({answer_confidence:.2f}), using OpenAI for accurate response")
        
        # Initialize conversation history for this session
        if session_id not in _conversation_history:
            _conversation_history[session_id] = []
        
        history = _conversation_history[session_id]
        
        # Build system message
        lang_name_map = {
            "en": "English",
            "hi": "Hindi",
            "te": "Telugu",
            "ta": "Tamil",
        }
        lang_name = lang_name_map.get(language.lower(), "English")
        
        system_message = {
            "role": "system",
            "content": f"""You are a professional customer support AI agent handling escalated calls.
Your goal is to resolve customer issues with empathy and efficiency.
- Listen carefully to the customer's problem
- Provide clear, helpful solutions
- Be empathetic and professional
- Keep responses concise (under 100 words)
- Respond in {lang_name}
Customer name: {user_name if user_name else 'Guest'}."""
        }
        
        # Add user message to history
        history.append({"role": "user", "content": message})
        
        # Keep only last 6 messages to reduce context
        if len(history) > 6:
            history = history[-6:]
            _conversation_history[session_id] = history
        
        # Call OpenAI
        response = openai_client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[system_message] + history,
            max_tokens=120,
            temperature=0.6,
            top_p=0.9,
        )
        
        assistant_message = response.choices[0].message.content.strip()
        
        # Add to history
        history.append({"role": "assistant", "content": assistant_message})
        
        # Check resolution indicators
        resolution_keywords = ["resolved", "fixed", "solved", "working", "done", "understood", "help"]
        resolved = any(kw in assistant_message.lower() for kw in resolution_keywords)
        
        print(f"[escalation] OpenAI response generated (resolved={resolved})")
        
        reply = assistant_message if language.lower() == "en" else _translate(assistant_message, "en", language)
        
        return jsonify({
            "text": reply,
            "resolved": resolved,
            "nextAction": "continue",
            "confidence": 0.9,  # High confidence for OpenAI
            "responseSource": "openai",
            "autoSpeak": True
        })
        
    except Exception as e:
        print(f"[escalation] Agent error: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({
            "text": "I apologize for the technical difficulty. Could you please repeat your request?",
            "resolved": False,
            "nextAction": "continue",
            "confidence": 0.0,
            "responseSource": "error",
            "autoSpeak": False
        }), 500

if __name__ == "__main__":
    # Preload artifacts if present
    try:
        if _artifacts_present():
            load_artifacts()
    except Exception as _:
        pass

    port = int(os.environ.get("PORT", "8000"))
    app.run(host="0.0.0.0", port=port)
