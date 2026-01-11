#!/usr/bin/env python3
import re
import sys
import os

# Definition of Emojis for sections/targets (Runtime Injection)
# This keeps the Makefile clean (ASCII) but the output rich (Emoji)
ICONS = {
    # Sections
    "Development": "🚀",
    "Build & Setup": "🔨",
    "Database": "🗄️",
    "Quality & Security": "🛡️",
    "Shells": "💻",
    "Logs": "📜",
    "Cleanup": "🧹",
    "Monitoring": "📊",
    # Common words matching
    "test": "🧪",
    "lint": "🔍",
    "fix": "🔧",
    "audit": "🔒",
    "build": "🏗️",
    "start": "▶️",
    "stop": "🛑",
    "clean": "🧹",
    "db": "🗄️",
    "backend": "🐍",
    "frontend": "⚛️",
    "go": "🔵",
    "rust": "🦀",
    "radius": "📡",
    "worker": "👷",
    "scheduler": "⏰",
    "help": "ℹ️",
    "info": "ℹ️",
    "dashboard": "📊",
    "deep": "🚿",
    "nuke": "💀",
    "docker-health": "🏥",
    "health": "🏥",
}


def get_icon(name, desc):
    # Try exact match on name parts
    parts = name.lower().split("-")
    for part in parts:
        if part in ICONS:
            return ICONS[part]

    # Try scanning description
    desc_lower = desc.lower()
    for key, icon in ICONS.items():
        if key in desc_lower:
            return icon

    return "🔹"  # Default bullet


def main():
    makefile_path = sys.argv[1]

    try:
        with open(makefile_path, "r", encoding="utf-8") as f:
            lines = f.readlines()
    except Exception as e:
        print(f"Error reading Makefile: {e}")
        sys.exit(1)

    sections = {}
    current_section = "General"
    sections[current_section] = []

    regex_section = re.compile(r"^##@\s+(.*)$")
    regex_target = re.compile(r"^([a-zA-Z0-9_-]+):.*?##\s+(.*)$")

    for line in lines:
        line = line.strip()

        # Match Section
        match_sec = regex_section.match(line)
        if match_sec:
            # Strip emojis from section name if they exist in source (legacy)
            raw_sec = match_sec.group(1)
            # Remove existing emojis from section title if any (simple regex for non-ascii)
            clean_sec = re.sub(r"[^\x00-\x7F]+", "", raw_sec).strip()
            current_section = clean_sec
            if current_section not in sections:
                sections[current_section] = []
            continue

        # Match Target
        match_target = regex_target.match(line)
        if match_target:
            target = match_target.group(1)
            desc = match_target.group(2)
            # Ensure description is clean (strip existing source emojis if any remained)
            # desc = re.sub(r'[^\x00-\x7F]+', '', desc).strip()
            # Actually, user wants us to MANUALY strip them in source.
            # But specific "runtime output" request means we can re-add them here.

            sections[current_section].append((target, desc))

    # ANSI Colors
    BOLD = "\033[1m"
    CYAN = "\033[36m"
    YELLOW = "\033[93m"
    MAGENTA = "\033[95m"
    RESET = "\033[0m"
    DIM = "\033[2m"

    print(f"\n{BOLD}{MAGENTA}CAMPUS NMS - MANAGEMENT CONSOLE{RESET}")
    print(f"{CYAN}Usage: make [target]{RESET}\n")

    # Order of sections preference
    known_order = [
        "Development",
        "Build & Setup",
        "Database",
        "Quality & Security",
        "Shells",
        "Logs",
        "Cleanup",
        "Monitoring",
    ]

    # Print Known Sections first
    for sec in known_order:
        if sec in sections and sections[sec]:
            icon = ICONS.get(sec, "")
            print(f"{BOLD}{icon} {sec}{RESET}")
            for target, desc in sections[sec]:
                # Dynamic Icon for target
                t_icon = get_icon(target, desc)
                print(f"  {CYAN}{target:<20}{RESET} {t_icon} {desc}")
            print("")
            del sections[sec]

    # Print Remaining Sections
    for sec, items in sections.items():
        if not items:
            continue
        if sec == "General":
            continue  # Skip general if empty or handle last
        print(f"{BOLD}{sec}{RESET}")
        for target, desc in items:
            t_icon = get_icon(target, desc)
            print(f"  {CYAN}{target:<20}{RESET} {t_icon} {desc}")
        print("")

    if "General" in sections and sections["General"]:
        print(f"{BOLD}Other{RESET}")
        for target, desc in sections["General"]:
            t_icon = get_icon(target, desc)
            print(f"  {CYAN}{target:<20}{RESET} {t_icon} {desc}")
        print("")


if __name__ == "__main__":
    main()
