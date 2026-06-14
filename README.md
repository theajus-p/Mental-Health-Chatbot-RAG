# Mental Health Chatbot

Mental Health Chatbot is a full-stack retrieval-augmented chat application designed to deliver grounded, document-aware responses through a clean dual-mode interface. The project combines a React frontend, a FastAPI backend, local LLM inference with `llama-cpp`, vector search with Chroma, and an AWS deployment path built with CDK and Helm.

The repository is organized as a monorepo so product, API, and infrastructure concerns can evolve together. It supports local development with Docker Compose and is structured for cloud deployment on AWS EKS with separate backend paths for lighter and larger model workloads.

## What The Project Includes

- A chat-first web experience built with React, Vite, and TypeScript
- Two response modes for different latency and reasoning profiles: `Fast` and `Thinking`
- A FastAPI backend that exposes chat, feedback, and health endpoints
- Retrieval-augmented generation powered by Chroma vector storage and LangChain
- Local model execution through `llama-cpp-python`
- Feedback capture for bot responses
- Dockerized local development for frontend and backend
- AWS infrastructure definitions for S3, DynamoDB, VPC, EKS, and GPU-capable node groups
- A Helm chart for Kubernetes deployment, including split backend service patterns
- CI automation for build and infrastructure validation workflows

## Product Overview

The application is designed around a simple user flow:

1. A user selects either `Fast` or `Thinking` mode in the chat interface.
2. The frontend sends the prompt to the backend with the selected model hint.
3. The backend retrieves relevant document context from Chroma.
4. A local LLM generates a response using the retrieved context.
5. The interface displays the answer and allows the user to copy it or submit thumbs-up / thumbs-down feedback.

This structure makes the app suitable for knowledge-grounded conversational experiences where response quality depends on curated source material rather than a purely free-form chatbot.

## Architecture

### Frontend

The frontend lives in `frontend/` and is built with React 19, TypeScript, Vite, and Tailwind CSS. The UI centers on a minimal chat experience with:

- Mode switching between `Fast` and `Thinking`
- Message history in a single conversation view
- Copy-to-clipboard support for assistant responses
- Inline feedback actions for each assistant message
- Flexible backend routing through either a shared API base URL or separate URLs for each model tier

### Backend

The backend lives in `backend/` and is implemented with FastAPI. Its responsibilities include:

- Accepting chat requests via `GET /chat`
- Accepting response feedback via `POST /feedback`
- Exposing a health endpoint at `GET /health`
- Loading an existing local Chroma store on startup
- Bootstrapping a Chroma vector store from documents in S3 when a local store is not already present
- Running retrieval-augmented generation with LangChain and `LlamaCpp`
- Persisting user feedback locally in SQLite

The backend supports two model variants:

- `small`, surfaced in the UI as `Fast`
- `large`, surfaced in the UI as `Thinking`

This separation allows the application to balance responsiveness and answer depth without changing the user experience.

### Knowledge Retrieval

The retrieval pipeline is document-driven:

- Source material is loaded from S3
- Documents are chunked with `RecursiveCharacterTextSplitter`
- Embeddings are generated with `sentence-transformers/all-MiniLM-L6-v2`
- Chunks are stored in Chroma for retrieval
- Retrieved context is passed into a LangChain `RetrievalQA` chain backed by `llama-cpp`

For local workflows, the persisted Chroma directory can be mounted directly so the application can start quickly without rebuilding the vector store each time.

### Infrastructure

The infrastructure code lives in `infra/` and provides an AWS-oriented deployment foundation:

- An S3 bucket for source documents
- A DynamoDB table for feedback events
- A VPC for Kubernetes resources
- An EKS control plane definition
- A GPU-capable managed node group sized for model-serving workloads
- A Helm chart for Kubernetes deployment

The Helm chart supports deployment patterns where smaller and larger model services can be exposed independently, which matches the frontend's support for split routing.

## Repository Layout

```text
.
├── backend/                 FastAPI app, models, local data, and vector store
├── frontend/                React + Vite chat application
├── infra/                   AWS CDK app and Helm chart
├── docker-compose.yml       Local multi-service development entrypoint
└── .github/workflows/ci.yml CI pipeline
```

## Local Development

### Prerequisites

- Docker and Docker Compose
- Local model files in `backend/models/`
- Optional AWS credentials if you want to bootstrap the vector store from S3 instead of using an existing local Chroma store

### Environment Setup

Create environment files from the provided examples:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Backend environment highlights:

- `S3_BUCKET` and `DOCS_S3_KEY` control document bootstrap
- `LLAMA_SMALL_MODEL_PATH` and `LLAMA_LARGE_MODEL_PATH` define model file locations
- `CHROMA_PERSIST_DIR` defines where the vector store is stored
- `FEEDBACK_DB_PATH` defines the local feedback database location
- `CORS_ORIGINS` controls allowed frontend origins

Frontend environment highlights:

- `VITE_BACKEND_URL` for a single shared backend
- `VITE_FAST_BACKEND_URL` and `VITE_THINKING_BACKEND_URL` for split deployments

### Running The Stack

Start the application locally with:

```bash
docker compose up --build
```

This starts:

- the FastAPI backend on `http://localhost:8000`
- the frontend on `http://localhost:3000`

## API Surface

### `GET /chat`

Query parameters:

- `query`: the user prompt
- `model`: one of `fast`, `thinking`, `small`, or `large`

Response shape:

```json
{
  "query": "How can I calm down during a panic episode?",
  "answer": "…",
  "model": "small"
}
```

### `POST /feedback`

Request body:

```json
{
  "message_id": "optional-id",
  "feedback": "up",
  "user_query": "How can I sleep better?",
  "answer": "…"
}
```

### `GET /health`

Simple service health response:

```json
{
  "status": "ok"
}
```

## Deployment Model

The project is structured so the same product can be run in two common ways:

- A local, Docker-based setup for development and demos
- A Kubernetes-based AWS deployment using CDK for infrastructure and Helm for application rollout

The frontend can target:

- one backend URL that accepts model selection as a request parameter, or
- separate backend URLs for `Fast` and `Thinking` traffic

That routing flexibility makes it straightforward to deploy smaller and larger model services independently behind ingress rules or API paths.

## Continuous Integration

GitHub Actions validates the repository with a lightweight CI pipeline that covers:

- frontend dependency installation and production build
- backend Python syntax validation
- infrastructure dependency installation, build, and tests
- CDK synthesis
- Helm chart rendering
- Docker Compose configuration validation

## Technology Stack

- Frontend: React, TypeScript, Vite, Tailwind CSS, Axios
- Backend: FastAPI, LangChain, `llama-cpp-python`, Chroma, Sentence Transformers
- Data and storage: SQLite, Chroma, Amazon S3, Amazon DynamoDB
- Infrastructure: AWS CDK, Helm, Amazon EKS
- Tooling: Docker Compose, GitHub Actions, Jest, TypeScript

## Notes For Contributors

- Place GGUF model files in `backend/models/`
- Keep `backend/chroma_store/` available if you want to reuse an existing vector index locally
- Build-time frontend environment variables should match the target deployment topology
- The backend expects document-backed retrieval to be available before chat requests are served
