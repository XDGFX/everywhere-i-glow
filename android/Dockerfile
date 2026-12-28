# Builds the page and everything Android; see docs/reference/android-build.md.
FROM oven/bun:1.5.0 AS page
WORKDIR /src
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY build.ts ./
COPY data data
COPY scripts scripts
COPY src src
ARG SYNC
RUN bun run build

# Google only ships the Linux build tools for amd64.
FROM --platform=linux/amd64 eclipse-temurin:21-jdk AS sdk
ENV ANDROID_HOME=/sdk
RUN apt-get update && apt-get install -y --no-install-recommends unzip && rm -rf /var/lib/apt/lists/*
RUN curl -fsSo /tmp/tools.zip https://dl.google.com/android/repository/commandlinetools-linux-17093898_latest.zip \
 && unzip -q /tmp/tools.zip -d /tmp && rm /tmp/tools.zip \
 && (yes || true) | /tmp/cmdline-tools/bin/sdkmanager --sdk_root=/sdk --licenses >/dev/null \
 && /tmp/cmdline-tools/bin/sdkmanager --sdk_root=/sdk "platforms;android-36" "build-tools;36.0.0" >/dev/null \
 && rm -rf /tmp/cmdline-tools

FROM sdk AS apk
WORKDIR /src/android
COPY android ./
COPY --from=page /src/dist/android ../dist/android
RUN --mount=type=cache,target=/root/.gradle \
    --mount=type=secret,id=key,target=/root/.config/have-been/release.jks \
    --mount=type=secret,id=signing,target=/root/.config/have-been/signing.properties \
    ./gradlew --no-daemon --console=plain assembleDebug assembleRelease bundleRelease \
 && mkdir /out && cp app/build/outputs/apk/*/*.apk app/build/outputs/bundle/release/*.aab /out/

FROM scratch
COPY --from=apk /out /
