# Stops and starts Agent Hub many times, and asks launchd what happened when the server has no supervisor.
job="gui/$(id -u)/com.triunitystudios.agenthub"
mkdir -p "$HOME/.local/bin"
bun run build --version 999.0.1 >/dev/null
cp "$(ls dist/agenthub-macos-* | head -1)" "$HOME/.local/bin/agenthub"
hub="$HOME/.local/bin/agenthub"
export AGENTHUB_INSTALL_NO_OPEN=1
"$hub" service install; sleep 5
bad=0
for i in $(seq 1 30); do
  "$hub" stop >/dev/null
  if [ $((i % 3)) = 0 ]; then how=open; open -a "Agent Hub"; else how=start; "$hub" start >/dev/null; fi
  seen=""
  for look in $(seq 1 14); do
    a="$(curl -s -m 3 -w ' %{time_total}' http://127.0.0.1:7460/api/desktop/status)"
    case "$a" in *'"supervised":true'*) seen="${seen}+";; *'"supervised":false'*) seen="${seen}F";; *) seen="${seen}-";; esac
    sleep 0.3
  done
  echo "$i $how $seen $(launchctl print "$job" 2>&1 | grep -E '^\s(state|pid|runs|last exit code|last terminating signal) ' | tr -s '\t\n' ' ')"
  case "$seen" in *F* | *+*-*)
    bad=$((bad + 1))
    ps -axo pid,ppid,pgid,lstart,command | grep -E "[a]genthub"
    launchctl print "$job" | head -60
    tail -12 "$HOME/.config/agenthub/logs/agenthub.log"
    [ $bad -gt 3 ] || log show --last 25s --style compact --predicate 'process == "launchd" AND eventMessage CONTAINS "agenthub"' | cut -c1-260 | tail -45
    ;;
  esac
done
echo "bad: $bad"
