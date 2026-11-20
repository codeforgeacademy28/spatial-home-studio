# Build with an immutable upstream PyNite checkout mounted at /opt/pynite-source.
FROM python:3.11.14-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PYTHONPATH=/opt/pynite-source
RUN groupadd --gid 65532 solver && useradd --uid 65532 --gid solver --no-create-home --shell /usr/sbin/nologin solver
WORKDIR /app
COPY --chown=65532:65532 worker.py /app/worker.py
COPY --chown=65532:65532 requirements.lock /app/requirements.lock
RUN pip install --no-cache-dir --require-hashes -r /app/requirements.lock
COPY --chown=65532:65532 /opt/pynite-source /opt/pynite-source
USER 65532:65532
ENTRYPOINT ["python", "/app/worker.py"]
