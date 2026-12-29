FROM python:3.12-slim

WORKDIR /app

RUN useradd --create-home --shell /usr/sbin/nologin argus

COPY pyproject.toml ./
RUN pip install --no-cache-dir .

COPY app ./app
RUN chown -R argus:argus /app

USER argus

CMD ["python", "-m", "app.main"]