import logging
import os
import sqlite3
from pathlib import Path
from typing import Any, List, Literal
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from pydantic import BaseModel

from langchain_community.document_loaders import S3FileLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_community.vectorstores import Chroma
from langchain.chains import RetrievalQA
from langchain_community.llms import LlamaCpp

# For embeddings
from sentence_transformers import SentenceTransformer
from langchain_core.embeddings.embeddings import Embeddings  # interface

load_dotenv()
logger = logging.getLogger(__name__)

# Custom embedding class wrapper if needed
class HuggingFaceEmbeddingsLocal(Embeddings):
    def __init__(self, model_name: str = "sentence-transformers/all-MiniLM-L6-v2"):
        self.model = SentenceTransformer(model_name)

    def embed_documents(self, texts: List[str]) -> List[List[float]]:
        return self.model.encode(texts, show_progress_bar=False).tolist()

    def embed_query(self, query: str) -> List[float]:
        return self.model.encode([query], show_progress_bar=False)[0].tolist()

app = FastAPI()

cors_origins = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://127.0.0.1:3000,http://localhost:3000,http://localhost:5173",
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

S3_BUCKET = os.getenv("S3_BUCKET", "mental-chatbot-docs")
DOCS_S3_KEY = os.getenv("DOCS_S3_KEY", "cbt.pdf")
MODEL_PATH = os.getenv("LLAMA_CPP_MODEL_PATH", "models/qwen1_5-1_8b-chat-q4_k_m.gguf")
N_CTX = int(os.getenv("LLAMA_N_CTX", "2048"))
TEMPERATURE = float(os.getenv("LLAMA_TEMPERATURE", "0.0"))
N_GPU_LAYERS = int(os.getenv("LLAMA_N_GPU_LAYERS", "0"))
VERBOSE = os.getenv("LLAMA_VERBOSE", "false").lower() in ("true", "1", "yes")
MODEL_VARIANT = os.getenv("MODEL_VARIANT", "small").strip().lower()
CHROMA_COLLECTION_NAME = os.getenv("CHROMA_COLLECTION_NAME", "chatbot_docs")
persist_dir = Path(os.getenv("CHROMA_PERSIST_DIR", "./chroma_store"))
feedback_db_path = Path(os.getenv("FEEDBACK_DB_PATH", "./data/feedback.db"))

vectorstore = None
llm_cache: dict[str, LlamaCpp] = {}


class FeedbackPayload(BaseModel):
    feedback: Literal["up", "down"]
    answer: str
    message_id: str | None = None
    user_query: str | None = None


MODEL_ALIASES = {
    "fast": "small",
    "small": "small",
    "thinking": "large",
    "large": "large",
}


def model_env_name(model_name: str, setting: str) -> str:
    return f"LLAMA_{model_name.upper()}_{setting}"

def get_model_setting(
    model_name: str,
    setting: str,
    generic_value: str | None,
    default_value: str,
) -> str:
    specific_value = os.getenv(model_env_name(model_name, setting))
    if specific_value is not None:
        return specific_value
    if MODEL_VARIANT == model_name and generic_value is not None:
        return generic_value
    return default_value


def get_model_config(model_name: str) -> dict[str, Any]:
    defaults = {
        "small": {
            "path": "models/qwen1_5-1_8b-chat-q4_k_m.gguf",
            "n_ctx": "2048",
        },
        "large": {
            "path": "models/qwen1_5-7b-chat-q4_k_m.gguf",
            "n_ctx": "4096",
        },
    }
    model_defaults = defaults[model_name]

    return {
        "key": model_name,
        "path": get_model_setting(
            model_name,
            "MODEL_PATH",
            os.getenv("LLAMA_CPP_MODEL_PATH"),
            model_defaults["path"],
        ),
        "n_ctx": int(
            get_model_setting(
                model_name,
                "N_CTX",
                os.getenv("LLAMA_N_CTX"),
                model_defaults["n_ctx"],
            )
        ),
        "temperature": TEMPERATURE,
        "n_gpu_layers": N_GPU_LAYERS,
        "verbose": VERBOSE,
    }


def resolve_model_choice(model: str | None) -> str:
    if not model:
        return MODEL_VARIANT if MODEL_VARIANT in ("small", "large") else "small"

    normalized = model.strip().lower()
    resolved = MODEL_ALIASES.get(normalized)
    if resolved is None:
        raise HTTPException(
            status_code=400,
            detail="Unsupported model. Use fast or thinking.",
        )
    return resolved


def get_llm(model_name: str) -> LlamaCpp:
    config = get_model_config(model_name)
    model_path = Path(config["path"])

    if not model_path.exists():
        friendly_name = "Thinking" if model_name == "large" else "Fast"
        raise HTTPException(
            status_code=503,
            detail=(
                f"{friendly_name} mode is not available because the model file "
                f"was not found at {model_path}."
            ),
        )

    cache_key = (
        f"{config['key']}:{config['path']}:{config['n_ctx']}:"
        f"{config['temperature']}:{config['n_gpu_layers']}:{config['verbose']}"
    )

    if cache_key not in llm_cache:
        logger.info("Loading %s model from %s", model_name, model_path)
        llm_cache[cache_key] = LlamaCpp(
            model_path=str(model_path),
            n_ctx=config["n_ctx"],
            temperature=config["temperature"],
            n_gpu_layers=config["n_gpu_layers"],
            verbose=config["verbose"],
        )

    return llm_cache[cache_key]


def get_embeddings() -> HuggingFaceEmbeddingsLocal:
    return HuggingFaceEmbeddingsLocal()


def load_vectorstore_from_disk() -> Chroma:
    return Chroma(
        persist_directory=str(persist_dir),
        embedding_function=get_embeddings(),
        collection_name=CHROMA_COLLECTION_NAME,
    )


def build_vectorstore_from_s3() -> Chroma:
    loader = S3FileLoader(bucket=S3_BUCKET, key=DOCS_S3_KEY)
    docs = loader.load()

    if not docs:
        raise RuntimeError(f"No documents loaded from s3://{S3_BUCKET}/{DOCS_S3_KEY}")

    splitter = RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=200)
    split_docs = splitter.split_documents(docs)

    return Chroma.from_documents(
        documents=split_docs,
        embedding=get_embeddings(),
        persist_directory=str(persist_dir),
        collection_name=CHROMA_COLLECTION_NAME,
    )


def init_feedback_db() -> None:
    feedback_db_path.parent.mkdir(parents=True, exist_ok=True)

    with sqlite3.connect(feedback_db_path) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS feedback (
                feedback_id TEXT PRIMARY KEY,
                feedback TEXT NOT NULL,
                user_query TEXT,
                answer TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.commit()

@app.on_event("startup")
def startup_load_docs():
    global vectorstore
    persist_dir.mkdir(parents=True, exist_ok=True)
    init_feedback_db()

    if (persist_dir / "chroma.sqlite3").exists():
        logger.info("Loading persisted vector store from %s", persist_dir)
        vectorstore = load_vectorstore_from_disk()
        return

    try:
        logger.info("No local vector store found. Bootstrapping from S3.")
        vectorstore = build_vectorstore_from_s3()
    except Exception as exc:
        logger.warning("Vector store initialization skipped: %s", exc)
        vectorstore = None

@app.get("/chat")
def chat(
    query: str = Query(...),
    model: str | None = Query(default=None),
):
    global vectorstore
    if vectorstore is None:
        raise HTTPException(
            status_code=503,
            detail=(
                "Knowledge base not initialized. Mount backend/chroma_store for local "
                "development or provide S3 access to bootstrap it."
            ),
        )

    retriever = vectorstore.as_retriever()
    resolved_model = resolve_model_choice(model)
    llm = get_llm(resolved_model)

    qa = RetrievalQA.from_chain_type(llm=llm, retriever=retriever)
    answer = qa.run(query)
    return {"query": query, "answer": answer, "model": resolved_model}


@app.post("/feedback")
def save_feedback(payload: FeedbackPayload):
    feedback_id = payload.message_id or str(uuid4())

    with sqlite3.connect(feedback_db_path) as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO feedback (
                feedback_id,
                feedback,
                user_query,
                answer,
                created_at
            ) VALUES (?, ?, ?, ?, datetime('now'))
            """,
            (
                feedback_id,
                payload.feedback,
                payload.user_query,
                payload.answer,
            ),
        )
        conn.commit()

    return {"status": "saved", "feedback_id": feedback_id}


@app.get("/health")
def health():
    return {"status": "ok"}
