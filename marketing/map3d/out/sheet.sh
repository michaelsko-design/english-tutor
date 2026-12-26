# usage: sheet.sh <option> t1 t2 ... -> out/stills/<option>-sheet.png
o=$1; shift; d="marketing/map3d/out/stills"
args=(); f=""; i=0; lab=""
for t in "$@"; do args+=(-i "$d/$o/t$(printf %.2f $t).png"); f+="[$i]scale=300:533[s$i];"; lab+="[s$i]"; i=$((i+1)); done
ffmpeg -y -v error "${args[@]}" -filter_complex "${f}${lab}hstack=$i" "$d/$o-sheet.png"
