set -eu
mkdir -p "$DATA_DIR/signatures"
chown node:node "$DATA_DIR"
chown clamav:clamav "$DATA_DIR/signatures"
(while true; do
  gosu clamav freshclam --datadir="$DATA_DIR/signatures" --stdout || echo "Virus signature update failed"
  sleep 21600
done) &
exec gosu node node server.js
