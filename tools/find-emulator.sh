# Sourced. Prints the adb serial of the running emulator of the AVD "$1", or nothing.
find_emulator() {
    for found in $(adb devices | awk '/^emulator-[0-9]+[[:space:]]+device$/ { print $1 }'); do
        name=$(adb -s "$found" emu avd name </dev/null 2>/dev/null | head -n 1 | tr -d '\r')
        if [ "$name" = "$1" ]; then echo "$found"; return; fi
    done
}
