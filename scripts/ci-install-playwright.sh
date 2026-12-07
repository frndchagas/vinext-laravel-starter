#!/usr/bin/env bash

set -euo pipefail

max_attempts=${PLAYWRIGHT_INSTALL_ATTEMPTS:-2}
attempt_timeout=${PLAYWRIGHT_INSTALL_TIMEOUT:-300s}
kill_after=${PLAYWRIGHT_INSTALL_KILL_AFTER:-15s}
apt_conf_path=${PLAYWRIGHT_APT_CONF_PATH:-/etc/apt/apt.conf.d/99-playwright-ci}
apt_lock_timeout=${PLAYWRIGHT_APT_LOCK_TIMEOUT:-120}
apt_retries=${PLAYWRIGHT_APT_RETRIES:-3}
apt_http_timeout=${PLAYWRIGHT_APT_HTTP_TIMEOUT:-30}
apt_cleanup_wait_seconds=${PLAYWRIGHT_APT_CLEANUP_WAIT_SECONDS:-5}
dpkg_wait_seconds=${PLAYWRIGHT_DPKG_WAIT_SECONDS:-60}
wait_interval=${PLAYWRIGHT_WAIT_INTERVAL:-1}

if [[ $# -eq 0 ]]; then
    set -- bun run --filter web test:e2e:install
fi

configure_apt() {
    local conf_dir
    conf_dir=$(dirname "$apt_conf_path")
    if [[ ! -d "$conf_dir" ]]; then
        return 0
    fi

    sudo tee "$apt_conf_path" >/dev/null <<EOF
DPkg::Lock::Timeout "${apt_lock_timeout}";
Acquire::Retries "${apt_retries}";
Acquire::http::Timeout "${apt_http_timeout}";
Acquire::https::Timeout "${apt_http_timeout}";
EOF
}

cleanup_apt_after_failure() {
    # Non-root `timeout` cannot signal root-owned `sudo apt-get` children
    # spawned by `playwright install --with-deps`, so an expired attempt can
    # leave `apt-get` holding `/var/lib/dpkg/lock-frontend` into the retry.
    if sudo pgrep -x apt-get >/dev/null 2>&1; then
        sudo pkill -TERM -x apt-get || true

        local second=0
        while (( second < apt_cleanup_wait_seconds )); do
            if ! sudo pgrep -x apt-get >/dev/null 2>&1; then
                break
            fi
            sleep "$wait_interval"
            second=$((second + 1))
        done

        if sudo pgrep -x apt-get >/dev/null 2>&1; then
            sudo pkill -KILL -x apt-get || true
        fi
    fi

    # Never SIGKILL dpkg itself; wait for any in-flight unpack/configure to exit.
    local dpkg_second=0
    while (( dpkg_second < dpkg_wait_seconds )); do
        if ! sudo pgrep -x dpkg >/dev/null 2>&1; then
            break
        fi
        sleep "$wait_interval"
        dpkg_second=$((dpkg_second + 1))
    done

    if command -v dpkg >/dev/null 2>&1; then
        if ! sudo env DEBIAN_FRONTEND=noninteractive dpkg --configure -a; then
            echo "::warning::dpkg --configure -a failed; continuing to the next attempt."
        fi
    fi
}

configure_apt

attempt=1
while (( attempt <= max_attempts )); do
    if timeout --kill-after="$kill_after" "$attempt_timeout" "$@"; then
        exit 0
    fi

    echo "::warning::Playwright install attempt ${attempt} failed or exceeded ${attempt_timeout}."

    if (( attempt < max_attempts )); then
        cleanup_apt_after_failure
    fi

    attempt=$((attempt + 1))
done

exit 1
