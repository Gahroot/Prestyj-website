# Five images for the First Win runner. Build with: npx tsx scripts/first-win-runner/cli.ts setup
#   app      runs a finished build: Node and Python only, no agent, no key
#   builder  app + EZ Coder + a headless browser: builds the software and tests it
#   checker  builder + the independent tester's script
#   sidecar  the two small programs written for this runner: gateway.mjs and link.mjs
FROM node:24-bookworm-slim AS app
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 ca-certificates procps \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /workspace /data \
  && chown node:node /workspace /data
USER node
WORKDIR /workspace

FROM app AS builder
ARG EZCODER_VERSION=6.10.0
USER root
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/browsers
RUN apt-get update \
  && apt-get install -y --no-install-recommends git ripgrep curl jq unzip fonts-liberation fonts-noto-color-emoji \
  && npm install -g --no-audit --no-fund @prestyj/cli@${EZCODER_VERSION} \
  # EZ Coder only needs this 400 MB program for "Sign in with Claude", which is not used here.
  && rm -rf /usr/local/lib/node_modules/@prestyj/cli/node_modules/@anthropic-ai/claude-agent-sdk-linux-* \
  && node /usr/local/lib/node_modules/@prestyj/cli/node_modules/playwright/cli.js install --with-deps chromium-headless-shell \
  && node -p "require('/usr/local/lib/node_modules/@prestyj/cli/node_modules/playwright/package.json').version" > /opt/playwright-version \
  && rm -rf /var/lib/apt/lists/* /root/.npm /root/.cache /tmp/*
# EZ Coder's shell drops most environment settings, so npm reads the gateway's address from a file.
RUN printf 'registry=http://gateway:8080/npm/\naudit=false\nfund=false\nupdate-notifier=false\n' > /usr/local/etc/npmrc
COPY build.sh verify.mjs /opt/first-win/
USER node

# Separate, so a build never sees how it will be tested.
FROM builder AS checker
USER root
RUN apt-get update \
  && apt-get install -y --no-install-recommends poppler-utils python3-xlrd \
  && rm -rf /var/lib/apt/lists/*
COPY check.mjs sources.py /opt/first-win/
USER node

FROM node:24-alpine AS sidecar
RUN mkdir -p /state && chown node:node /state
COPY gateway.mjs link.mjs /opt/first-win/
USER node
WORKDIR /opt/first-win
