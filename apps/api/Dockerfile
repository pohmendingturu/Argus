FROM rust:1-slim-bookworm AS builder

WORKDIR /app
COPY Cargo.toml Cargo.lock build.rs ./
COPY src ./src

RUN cargo build --release

FROM debian:bookworm-slim
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
RUN useradd --create-home --shell /usr/sbin/nologin argus

COPY --from=builder /app/target/release/argus-api /usr/local/bin/argus-api
RUN mkdir -p /app/storage/app/private/uploads && chown -R argus:argus /app

USER argus
ENV APP_HOST=0.0.0.0
EXPOSE 8000

CMD ["argus-api"]