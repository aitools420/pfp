#!/bin/sh
# Replaced by build.py on 2026-12-25: every ring now has its own page, so copying index.html around would undo that.
cd "$(dirname "$0")" && exec python3 build.py
