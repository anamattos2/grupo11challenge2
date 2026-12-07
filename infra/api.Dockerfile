FROM python:3.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HF_HOME=/runtime/modelos
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends \
    tesseract-ocr tesseract-ocr-por fonts-dejavu-core libgomp1 \
    && rm -rf /var/lib/apt/lists/*
COPY apps/api/requirements.txt /tmp/api-requirements.txt
RUN pip install --no-cache-dir -r /tmp/api-requirements.txt
# CPU: evita baixar bibliotecas CUDA num ambiente de demonstração local.
RUN pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu
COPY packages/ai /app/packages/ai
RUN pip install --no-cache-dir './packages/ai[vector,agents,llm]'
COPY apps/api /app/apps/api
COPY contracts /app/contracts
COPY knowledge/catalogo.json /app/knowledge/catalogo.json
COPY infra/iniciar_api.py infra/preparar_indice.py /app/infra/
RUN mkdir -p /runtime/indice /runtime/modelos /runtime/comprovantes
EXPOSE 8000
# Servidor de desenvolvimento, restrito ao proxy e à demonstração local.
CMD ["python", "infra/iniciar_api.py"]
