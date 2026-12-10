#!/usr/bin/env bash
set -uo pipefail

if [[ $# -eq 0 ]]; then
  echo "Usage: gradle-retry.sh <gradle command and arguments...>" >&2
  exit 2
fi

max_attempts="${GRADLE_RETRY_MAX_ATTEMPTS:-4}"
if ! [[ "$max_attempts" =~ ^[1-9][0-9]*$ ]]; then
  echo "GRADLE_RETRY_MAX_ATTEMPTS must be a positive integer." >&2
  exit 2
fi

attempt=1
while (( attempt <= max_attempts )); do
  log_file="$(mktemp)"
  echo "Gradle attempt $attempt/$max_attempts: $*"
  "$@" 2>&1 | tee "$log_file"
  command_status=${PIPESTATUS[0]}

  if (( command_status == 0 )); then
    rm -f "$log_file"
    exit 0
  fi

  if ! grep -Eiq 'Received status code (429|5[0-9]{2})|HTTP (429|5[0-9]{2})|status code: (429|5[0-9]{2})' "$log_file"; then
    echo "Gradle failed for a non-retryable reason; stopping without masking the failure." >&2
    rm -f "$log_file"
    exit "$command_status"
  fi

  rm -f "$log_file"
  if (( attempt == max_attempts )); then
    echo "Gradle dependency server remained rate-limited after $max_attempts attempts." >&2
    exit "$command_status"
  fi

  delay=$((15 * (2 ** (attempt - 1))))
  if (( delay > 90 )); then delay=90; fi
  echo "Transient dependency repository HTTP throttling detected. Retrying in $delay seconds..." >&2
  sleep "$delay"
  attempt=$((attempt + 1))
done
