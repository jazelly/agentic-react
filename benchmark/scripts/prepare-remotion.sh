#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
task=fitness-recap-video-in-remotion
revision=da83f84f8fbcec3cbf0f2b17c98ebc811355c2df
checkout=work/frontier-swe-v2
arm=work/variants/frontierswe-v2/control
mkdir -p "$arm"
if [[ ! -d "$checkout/.git" ]]; then
  git clone --filter=blob:none --no-checkout https://github.com/Proximal-Labs/frontier-swe-v2.git "$checkout"
fi
git -C "$checkout" sparse-checkout set "tasks/$task"
git -C "$checkout" checkout --detach "$revision"
mkdir -p "$arm/$task"
git -C "$checkout" archive "$revision:tasks/$task" | tar -x -C "$arm/$task"
