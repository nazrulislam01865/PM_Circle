#!/bin/sh
# LOCAL DEVELOPMENT ONLY: never grant a production web worker access to Docker.
set -eu
work="$1"
mode="$2"
case "$(basename "$work")" in pm-native-*) ;; *) exit 2;; esac
[ "$mode" = pdf ] || [ "$mode" = sample ] || exit 2
[ -d "$work" ] && [ ! -L "$work" ] || exit 2
exec docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges --memory 768m --cpus 1 --pids-limit 80 --user "$(id -u):$(id -g)" --env HOME=/tmp --tmpfs /tmp:rw,nosuid,nodev,size=128m --mount "type=bind,src=$work,dst=/work" pmwaypoint-native-resume:local "$mode"
