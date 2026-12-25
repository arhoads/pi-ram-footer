# Pi RAM Footer

Shows live system RAM usage in Pi's footer on macOS and Linux. The bar appears for `llama.cpp` models or models served over localhost.

```text
RAM 55% used ▰▰▰▰▰▰▱▱▱▱
```

## Install

From npm (once published):

```sh
pi install npm:pi-ram-footer
```

Or install from GitHub:

```sh
pi install git:github.com/arhoads/pi-ram-footer
```

Requires Pi 1.11.0 or later. Run `/reload` after installing.

## How RAM usage is calculated

- **macOS:** Uses `vm_stat` to add non-purgeable anonymous memory, wired memory, and RAM occupied by the compressor, then divides by total physical RAM.
- **Linux:** Uses `(MemTotal - MemAvailable) / MemTotal` from `/proc/meminfo`, so reclaimable cache isn't counted as used.

The bar shows a rounded percentage of system RAM, not just the model's memory. Swap isn't included.
