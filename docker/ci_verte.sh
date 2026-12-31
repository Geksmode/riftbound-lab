#!/usr/bin/env bash
# Waits for the result of ci.yml on a commit: exit 0 when one run is green, 1 when all the runs ended without success,
# or when there is no result after the time limit. docker.yml calls it before it publishes an image.
#
#   docker/ci_verte.sh <owner/repo> <commit SHA> [limit in minutes, default 45]
#
# A cancelled CI is not green: the image of that commit stays unpublished, and the next push to main publishes.
set -uo pipefail
repo="$1"; sha="$2"; limit=$(( ${3:-45} * 60 ))
while :; do
  # "status/conclusion" of each run. An API error gives an empty list: the script waits and asks again.
  runs="$(gh api "repos/$repo/actions/workflows/ci.yml/runs?head_sha=$sha&per_page=20" \
    --jq '.workflow_runs[] | "\(.status)/\(.conclusion)"')" || runs=""
  if grep -qx "completed/success" <<<"$runs"; then echo "CI is green on $sha"; exit 0; fi
  if [ -n "$runs" ] && ! grep -qv "^completed/" <<<"$runs"; then
    echo "CI ended without success on $sha: ${runs//$'\n'/, }. Image not published." >&2
    echo "After a green rerun of the CI, rerun this job." >&2
    exit 1
  fi
  if [ "$SECONDS" -ge "$limit" ]; then echo "No CI result on $sha after $((limit / 60)) min. Image not published." >&2; exit 1; fi
  echo "CI: ${runs:-no run yet}. New check in 30 s."
  sleep 30
done
