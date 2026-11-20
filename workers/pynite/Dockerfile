# Build context must include the pinned upstream PyNite checkout at ./pynite-source.
FROM python:3.11.14-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PYTHONPATH=/opt/pynite-source
RUN groupadd --gid 65532 solver && useradd --uid 65532 --gid solver --no-create-home --shell /usr/sbin/nologin solver
WORKDIR /app
COPY worker.py /app/worker.py
COPY requirements.lock /app/requirements.lock
RUN pip install --no-cache-dir --disable-pip-version-check -r /app/requirements.lock
COPY pynite-source/ /opt/pynite-source/
RUN test -f /opt/pynite-source/Pynite/__init__.py
USER 65532:65532
ENTRYPOINT ["python", "/app/worker.py"]
