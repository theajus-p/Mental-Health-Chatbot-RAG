# Frontend

React + Vite + TypeScript frontend for the mental health chatbot.

## Features

- Chat interface with message history
- `Fast` and `Thinking` model modes
- Copy and thumbs feedback actions
- Support for either:
  - one shared backend URL, or
  - split backend URLs for `small` and `large` services

## Environment

Use `frontend/.env.example` as the starting point.

Default local setup:

```env
VITE_BACKEND_URL=http://localhost:8000
```

Optional split routing:

```env
VITE_FAST_BACKEND_URL=/api/small
VITE_THINKING_BACKEND_URL=/api/large
```

## Commands

```bash
npm install
npm run dev
npm run build
```

## Notes

The frontend reads backend URLs at build time, so production images should be
built with the correct environment values for the target deployment.
