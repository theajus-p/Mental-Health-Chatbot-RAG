# backend/Dockerfile
FROM python:3.11-slim

# set work directory
WORKDIR /app

# install system dependencies (adds OpenCV + PDF support)
RUN apt-get update && apt-get install -y \
    gcc \
    g++ \
    make \
    cmake \
    libpq-dev \
    libgl1 \
    libglib2.0-0 \
    poppler-utils \
    tesseract-ocr \
 && rm -rf /var/lib/apt/lists/*

# copy requirements first (for caching)
COPY requirements.txt .

# install Python deps
RUN pip install --no-cache-dir -r requirements.txt

# copy app code
COPY . .

# expose port
EXPOSE 8000

# run uvicorn server
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
