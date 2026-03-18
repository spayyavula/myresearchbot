FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8088

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl ca-certificates build-essential \
    && rm -rf /var/lib/apt/lists/*

# Install deps first (cached layer)
COPY requirements-vercel.txt /app/requirements.txt
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Copy source + frontend build (console must be in place before pip install
# so package-data includes it in the wheel)
COPY src /app/src
COPY console/dist /app/src/researchclaw/console
COPY setup.py pyproject.toml README.md LICENSE /app/
RUN pip install --no-cache-dir --no-deps .

EXPOSE 8088

CMD exec researchclaw app --host 0.0.0.0 --port ${PORT}
