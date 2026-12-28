// The USB code of each physical key. A simulator reads them with the Mac's own keyboard layout.
const usages = new Map()
const add = (first, ...codes) => codes.forEach((code, i) => usages.set(code, first + i))
add(0x04, ...[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(letter => `Key${letter}`))
add(0x1e, ...[...'1234567890'].map(digit => `Digit${digit}`))
add(0x28, 'Enter', 'Escape', 'Backspace', 'Tab', 'Space', 'Minus', 'Equal', 'BracketLeft', 'BracketRight', 'Backslash')
add(0x33, 'Semicolon', 'Quote', 'Backquote', 'Comma', 'Period', 'Slash', 'CapsLock')
add(0x4a, 'Home', 'PageUp', 'Delete', 'End', 'PageDown', 'ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp')
add(0x54, 'NumpadDivide', 'NumpadMultiply', 'NumpadSubtract', 'NumpadAdd', 'NumpadEnter')
add(0x59, ...[...'1234567890'].map(digit => `Numpad${digit}`), 'NumpadDecimal', 'IntlBackslash')
add(0xe0, 'ControlLeft', 'ShiftLeft', 'AltLeft')
add(0xe4, 'ControlRight', 'ShiftRight', 'AltRight')

export const usageOf = code => usages.get(code)
