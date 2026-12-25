FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PYTHONPATH=/app/backend:/app
WORKDIR /app
COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY backend /app/backend
COPY pipeline /app/pipeline
COPY database /app/database
COPY data/countries.geojson /app/data/countries.geojson
COPY data/snapshot /app/data/snapshot
COPY tests /app/tests
COPY pyproject.toml /app/pyproject.toml
RUN mkdir -p /app/data/raw && useradd --create-home --uid 10001 app && chown -R app:app /app
USER app
EXPOSE 8000
CMD ["uvicorn", "emberwatch.main:app", "--host", "0.0.0.0", "--port", "8000"]
