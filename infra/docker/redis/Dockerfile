FROM redis:7.4.12-alpine3.21@sha256:c5d34a98396a4775e223c74e929162c35c5a2182901ba26b50ade939941ce14b

# The production smoke build passes a new value on every run, so this upgrade
# never comes from the build cache. Builds without it behave as before.
ARG APK_UPGRADE_CACHE_BUST
RUN apk upgrade --no-cache
