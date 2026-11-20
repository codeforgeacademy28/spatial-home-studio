# Supply PYTHON_BASE_IMAGE as an immutable python:3.11.x-slim-bookworm@sha256:<digest>.
# The digest is intentionally required; a mutable tag is not an acceptable release input.
ARG PYTHON_BASE_IMAGE
FROM ${PYTHON_BASE_IMAGE} AS dependency-lock
WORKDIR /tmp/dependencies
COPY requirements.in ./requirements.in
RUN python -m pip install --no-cache-dir --disable-pip-version-check "pip-tools==7.5.2" \
 && pip-compile --generate-hashes --resolver=backtracking --output-file=requirements.lock requirements.in

FROM ${PYTHON_BASE_IMAGE}
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PYTHONPATH=/opt/pynite-source PIP_DISABLE_PIP_VERSION_CHECK=1
RUN groupadd --gid 65532 solver && useradd --uid 65532 --gid solver --no-create-home --shell /usr/sbin/nologin solver
WORKDIR /app
COPY worker.py /app/worker.py
COPY --from=dependency-lock /tmp/dependencies/requirements.lock /app/requirements.lock
RUN pip install --no-cache-dir --require-hashes -r /app/requirements.lock
COPY pynite-source/ /opt/pynite-source/
RUN test -f /opt/pynite-source/Pynite/__init__.py
USER 65532:65532
ENTRYPOINT ["python", "/app/worker.py"]
