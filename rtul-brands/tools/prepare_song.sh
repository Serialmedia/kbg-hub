#!/bin/sh
# Prepares the site's song from the MP3 as it was downloaded:  sh tools/prepare_song.sh "path/to/song.mp3"
#   assets/music-live.mp3   for the live site; it loads only when a visitor turns the sound on
#   assets/music.mp3        smaller, carried inside the one-file previews
# The song stays whole and unchanged; only the file size does. Then run: node build.mjs
set -e
cd "$(dirname "$0")/.."
[ -f "$1" ] || { echo "No such file: $1" >&2; exit 1; }
ffmpeg -y -v error -i "$1" -map 0:a:0 -map_metadata -1 -c:a libmp3lame -b:a 160k -ar 44100 -ac 2 assets/music-live.mp3
ffmpeg -y -v error -i "$1" -map 0:a:0 -map_metadata -1 -c:a libmp3lame -b:a 80k -ar 44100 -ac 2 assets/music.mp3
for f in assets/music-live.mp3 assets/music.mp3; do
  echo "$f  $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f") s  $(( $(wc -c < "$f") / 1024 )) KB"
done
